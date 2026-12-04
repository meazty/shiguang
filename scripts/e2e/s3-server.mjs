import { createServer } from "node:http";

/**
 * Minimal S3-compatible endpoint for e2e: accepts any SigV4 header (present
 * only, signature not verified) and serves the subset used by the storage
 * client — bucket list, ListObjectsV2, PUT/GET/DELETE object.
 */
export function startS3({ bucket = "files" } = {}) {
  const files = new Map();

  const send = (response, status, body = "", headers = {}) => {
    response.writeHead(status, {
      "content-length": Buffer.byteLength(body),
      ...headers,
    });
    response.end(body);
  };

  const xmlEscape = (value) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const updated = () => new Date().toISOString();

  const listXml = (prefix, maxKeys) => {
    const rows = [...files.entries()]
      .filter(([key]) => key.startsWith(prefix))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .slice(0, maxKeys)
      .map(
        ([key, entry]) =>
          `<Contents><Key>${xmlEscape(key)}</Key><LastModified>${xmlEscape(entry.updatedAt)}</LastModified><Size>${entry.body.length}</Size><StorageClass>STANDARD</StorageClass></Contents>`,
      )
      .join("");
    return (
      '<?xml version="1.0" encoding="UTF-8"?>' +
      `<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>${xmlEscape(bucket)}</Name><Prefix>${xmlEscape(prefix)}</Prefix><KeyCount>${files.size}</KeyCount><MaxKeys>${maxKeys}</MaxKeys><IsTruncated>false</IsTruncated>${rows}</ListBucketResult>`
    );
  };

  const server = createServer((request, response) => {
    if (!String(request.headers.authorization ?? "").startsWith("AWS4-HMAC-SHA256")) {
      send(response, 403, "forbidden");
      return;
    }
    const url = new URL(request.url ?? "/", "http://localhost");
    const pathname = decodeURIComponent(url.pathname).replace(/^\/+/, "");

    if (!pathname) {
      send(
        response,
        200,
        '<?xml version="1.0" encoding="UTF-8"?><ListAllMyBucketsResult><Buckets>' +
          `<Bucket><Name>${xmlEscape(bucket)}</Name><CreationDate>${updated()}</CreationDate></Bucket>` +
          "</Buckets></ListAllMyBucketsResult>",
        { "content-type": "application/xml" },
      );
      return;
    }

    if (pathname === bucket) {
      if (request.method !== "GET") {
        send(response, 405, "unsupported");
        return;
      }
      send(response, 200, listXml(url.searchParams.get("prefix") ?? "", Number(url.searchParams.get("max-keys") ?? 1000)), {
        "content-type": "application/xml",
      });
      return;
    }

    if (!pathname.startsWith(`${bucket}/`)) {
      send(response, 404, "no such bucket");
      return;
    }
    const key = pathname.slice(bucket.length + 1);

    if (request.method === "PUT") {
      const chunks = [];
      request.on("data", (chunk) => chunks.push(chunk));
      request.on("end", () => {
        files.set(key, {
          body: Buffer.concat(chunks),
          contentType:
            request.headers["content-type"] ?? "application/octet-stream",
          updatedAt: updated(),
        });
        send(response, 200);
      });
      return;
    }
    if (request.method === "GET") {
      const entry = files.get(key);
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
      if (!files.delete(key)) {
        send(response, 404, "not found");
        return;
      }
      send(response, 204);
      return;
    }
    send(response, 405, "unsupported");
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        url: `http://127.0.0.1:${address.port}`,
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
