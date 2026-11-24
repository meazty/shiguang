const base = "http://localhost:3210";
const s3 = {
  endpoint: "https://rustfs.vado.top:3000",
  region: "us-east-1",
  bucket: "files",
  accessKey: "fsadmin",
  secretKey: "lsjtmxk635",
  prefix: "shiguang/",
};
const gallery = {
  useStorageServer: true,
  endpoint: "",
  region: "us-east-1",
  bucket: "images",
  accessKey: "",
  secretKey: "",
  prefix: "",
};

await fetch(`${base}/api/storage`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ mode: "s3", s3, gallery }),
});
console.log("storage:", await (await fetch(`${base}/api/storage`)).text());

for (const target of ["files", "gallery"]) {
  const response = await fetch(`${base}/api/storage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ target }),
  });
  console.log(target, await response.text());
}

const form = new FormData();
form.append(
  "file",
  new Blob([Buffer.from("hello split storage")], { type: "text/plain" }),
  "split.txt",
);
const uploaded = await (await fetch(`${base}/api/upload`, { method: "POST", body: form })).json();
console.log("upload:", uploaded);
console.log("proxy:", (await fetch(`${base}${uploaded.url}`)).status);

const galleryList = await (await fetch(`${base}/api/gallery`)).json();
console.log("gallery count:", galleryList.items.length, galleryList.items[0]?.url);
if (galleryList.items[0]) {
  console.log("gallery proxy:", (await fetch(`${base}${galleryList.items[0].url}`)).status);
}

/* independent gallery config (same server, explicit) */
await fetch(`${base}/api/storage`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    mode: "s3",
    s3: { ...s3, secretKey: "__keep__" },
    gallery: {
      ...gallery,
      useStorageServer: false,
      endpoint: s3.endpoint,
      accessKey: s3.accessKey,
      secretKey: "lsjtmxk635",
      bucket: "images",
    },
  }),
});
const independent = await (await fetch(`${base}/api/gallery`)).json();
console.log("independent gallery:", independent.ready, independent.items.length);

/* restore reuse mode */
await fetch(`${base}/api/storage`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    mode: "s3",
    s3: { ...s3, secretKey: "__keep__" },
    gallery: { ...gallery, secretKey: "__keep__" },
  }),
});
console.log("restored");
