import {
  deleteObject,
  getObject,
  listObjects,
  putObject,
  readStorageConfigAsync,
  s3Ready,
} from "@/lib/s3";
import {
  deleteWebdavObject,
  getWebdavObject,
  listWebdavObjects,
  putWebdavObject,
  readWebdavConfigAsync,
  webdavReady,
} from "@/lib/webdav";

export type RemoteProvider = "s3" | "webdav";

export type RemoteObject = {
  key: string;
  size: number;
  updatedAt: string;
};

export type RemoteStore = {
  provider: RemoteProvider;
  list(prefix: string, limit?: number): Promise<RemoteObject[]>;
  get(key: string): Promise<{ body: Buffer; contentType: string } | null>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export async function resolveRemoteStoreAsync(): Promise<RemoteStore | null> {
  const storage = await readStorageConfigAsync();
  if (s3Ready(storage)) {
    return {
      provider: "s3",
      list: (prefix, limit) => listObjects(prefix, limit),
      get: (key) => getObject(key),
      put: (key, body, contentType) => putObject(key, body, contentType).then(() => undefined),
      remove: (key) => deleteObject(key),
    };
  }
  const webdav = await readWebdavConfigAsync();
  if (webdavReady(webdav)) {
    return {
      provider: "webdav",
      list: (prefix, limit) => listWebdavObjects(webdav, prefix, limit),
      get: (key) => getWebdavObject(webdav, key),
      put: (key, body, contentType) => putWebdavObject(webdav, key, body, contentType),
      remove: (key) => deleteWebdavObject(webdav, key),
    };
  }
  return null;
}
