import { createServer } from "node:http";

/**
 * In-memory WebDAV server for e2e: Basic auth plus the subset the backup
 * client uses (PROPFIND depth 0/1, MKCOL, PUT, GET, DELETE).
 */
export function startWebdav({
  username = "e2e",
  password = "e2e-dav",
  root = "/dav",
} = {}) {
  const files = new Map();
  const dirs = new Set(["/", root]);
  const expected = `Basic ${Buffer.from(`${username}:${password}`, "utf8").toString("base64")}`;

  const send = (response, status, body = "", headers = {}) => {
    response.writeHead(status, {
      "content-length": Buffer.byteLength(body),
      ...headers,
    });
    response.end(body);
  };

  const escape = (value) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;");

  const propResponse = (pathname, isDir, size, updatedAt) =>
    `<d:response><d:href>${escape(pathname)}</d:href><d:propstat><d:prop>` +
    (isDir
      ? "<d:resourcetype><d:collection/></d:resourcetype>"
      : `<d:getcontentlength>${size}</d:getcontentlength><d:resourcetype/>`) +
    `<d:getlastmodified>${updatedAt}</d:getlastmodified>` +
    "</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>";

  const childrenOf = (dir) => {
    const prefix = dir === "/" ? "/" : `${dir}/`;
    const direct = (candidate) =>
      candidate.startsWith(prefix) &&
      !candidate.slice(prefix.length).replace(/\/$/, "").includes("/");
    const out = [];
    for (const candidate of dirs) {
      if (candidate !== dir && direct(candidate)) out.push(`${candidate}/`);
    }
    for (const candidate of files.keys()) {
      if (direct(candidate)) out.push(candidate);
    }
    return out;
  };

  const handlePropfind = (pathname, depth, response) => {
    const updated = new Date().toUTCString();
    if (files.has(pathname)) {
      const entry = files.get(pathname);
      send(
        response,
        207,
        `<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:">${propResponse(pathname, false, entry.body.length, entry.updatedAt)}</d:multistatus>`,
        { "content-type": "application/xml" },
      );
      return;
    }
    if (pathname !== "/" && !dirs.has(pathname)) {
      send(response, 404, "not found");
      return;
    }
    const entries = [propResponse(pathname, true, 0, updated)];
    if (depth === "1") {
      for (const child of childrenOf(pathname)) {
        if (files.has(child)) {
          const entry = files.get(child);
          entries.push(propResponse(child, false, entry.body.length, entry.updatedAt));
        } else {
          entries.push(propResponse(child, true, 0, updated));
        }
      }
    }
    send(
      response,
      207,
      `<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:">${entries.join("")}</d:multistatus>`,
      { "content-type": "application/xml" },
    );
  };

  const server = createServer((request, response) => {
    if (request.headers.authorization !== expected) {
      send(response, 401, "unauthorized", {
        "www-authenticate": 'Basic realm="e2e"',
      });
      return;
    }
    const url = new URL(request.url ?? "/", "http://localhost");
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.length > 1) pathname = pathname.replace(/\/+$/, "");
    const parent = pathname.split("/").slice(0, -1).join("/") || "/";

    if (request.method === "PROPFIND") {
      handlePropfind(pathname, String(request.headers.depth ?? "0"), response);
      return;
    }
    if (request.method === "MKCOL") {
      if (dirs.has(pathname)) {
        send(response, 405, "exists");
        return;
      }
      if (!dirs.has(parent)) {
        send(response, 409, "missing parent");
        return;
      }
      dirs.add(pathname);
      send(response, 201);
      return;
    }
    if (request.method === "PUT") {
      if (!dirs.has(parent)) {
        send(response, 409, "missing parent");
        return;
      }
      const chunks = [];
      request.on("data", (chunk) => chunks.push(chunk));
      request.on("end", () => {
        files.set(pathname, {
          body: Buffer.concat(chunks),
          contentType:
            request.headers["content-type"] ?? "application/octet-stream",
          updatedAt: new Date().toUTCString(),
        });
        send(response, 201);
      });
      return;
    }
    if (request.method === "GET") {
      const entry = files.get(pathname);
      if (!entry) {
        send(response, 404, "not found");
        return;
      }
      response.writeHead(200, {
        "content-length": entry.body.length,
        "content-type": entry.contentType,
      });
      response.end(entry.body);
      return;
    }
    if (request.method === "DELETE") {
      if (files.delete(pathname)) {
        send(response, 204);
        return;
      }
      dirs.delete(pathname);
      send(response, 404, "not found");
      return;
    }
    send(response, 405, "unsupported");
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        url: `http://127.0.0.1:${address.port}${root}`,
        count: () => files.size,
        keys: () => [...files.keys()],
        close: () =>
          new Promise((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}
