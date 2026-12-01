import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, test } from "node:test";
import { disconnectGoogle, readSecrets } from "../src/server/google";
import { mutate, readStore } from "../src/server/store";

const originalMkdir = fs.mkdirSync;
const originalWrite = fs.writeFileSync;
const originalDataDir = process.env.DATA_DIR;

function fsError(code: string, message: string) {
  const error = new Error(message) as NodeJS.ErrnoException;
  error.code = code;
  return error;
}

describe("unwritable data directory", { concurrency: false }, () => {
  afterEach(() => {
    fs.mkdirSync = originalMkdir;
    fs.writeFileSync = originalWrite;
    if (originalDataDir === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = originalDataDir;
  });

  test("mkdir ENOENT serves seeded demo canvases and keeps later edits in memory", async () => {
    const dir = path.join(os.tmpdir(), `canvas-enoent-${process.pid}-${Date.now()}`);
    process.env.DATA_DIR = dir;
    fs.mkdirSync = ((target: fs.PathLike, options?: fs.MakeDirectoryOptions) => {
      if (path.resolve(String(target)) === path.resolve(dir)) {
        const error = new Error(
          `ENOENT: no such file or directory, mkdir '${dir}'`,
        ) as NodeJS.ErrnoException;
        error.code = "ENOENT";
        error.syscall = "mkdir";
        error.path = dir;
        throw error;
      }
      return originalMkdir(target, options);
    }) as typeof fs.mkdirSync;

    const data = readStore();
    assert.equal(data.canvases[0]?.name, "今天");
    assert.ok(data.canvases.some((canvas) => canvas.name === "周报草稿"));
    assert.equal(fs.existsSync(path.join(dir, "store.json")), false);

    await mutate((store) => {
      store.canvases[0].name = "只活在这次进程里";
    });
    assert.equal(readStore().canvases[0]?.name, "只活在这次进程里");
    assert.equal(fs.existsSync(path.join(dir, "store.json")), false);

    const leaked = readStore();
    leaked.canvases[0].name = "不应写回";
    assert.equal(readStore().canvases[0]?.name, "只活在这次进程里");
  });

  test("mkdir EACCES serves seeded demo canvases", () => {
    const dir = path.join(os.tmpdir(), `canvas-eacces-${process.pid}-${Date.now()}`);
    process.env.DATA_DIR = dir;
    fs.mkdirSync = ((target: fs.PathLike, options?: fs.MakeDirectoryOptions) => {
      if (path.resolve(String(target)) === path.resolve(dir)) {
        throw fsError("EACCES", `EACCES: permission denied, mkdir '${dir}'`);
      }
      return originalMkdir(target, options);
    }) as typeof fs.mkdirSync;

    const data = readStore();
    assert.equal(data.canvases[0]?.name, "今天");
    assert.ok(data.canvases.some((canvas) => canvas.name === "周报草稿"));
    assert.equal(fs.existsSync(dir), false);
  });

  test("a secrets write failure leaves the saved board on disk", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "canvas-secrets-only-"));
    process.env.DATA_DIR = dir;
    const saved = readStore();
    saved.canvases[0].name = "磁盘上的今天";
    fs.writeFileSync(path.join(dir, "store.json"), JSON.stringify(saved));
    fs.writeFileSync = ((file: fs.PathLike, data: string, options?: fs.WriteFileOptions) => {
      if (String(file).endsWith(`${path.sep}secrets.json`)) {
        throw fsError("EACCES", "EACCES: permission denied, open 'secrets.json'");
      }
      return originalWrite(file, data, options);
    }) as typeof fs.writeFileSync;

    disconnectGoogle("calendar");
    assert.equal(readStore().canvases[0]?.name, "磁盘上的今天");
    assert.equal(fs.existsSync(path.join(dir, "secrets.json")), false);
    assert.deepEqual(readSecrets(), {});
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("a board write failure leaves saved tokens on disk", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "canvas-store-only-"));
    process.env.DATA_DIR = dir;
    fs.writeFileSync(
      path.join(dir, "secrets.json"),
      JSON.stringify({ google: { calendar: { access_token: "tok", expiry: 1, scope: "s" } } }),
    );
    fs.writeFileSync = ((file: fs.PathLike, data: string, options?: fs.WriteFileOptions) => {
      if (String(file).endsWith(`${path.sep}store.json`)) {
        throw fsError("EROFS", "EROFS: read-only file system, open 'store.json'");
      }
      return originalWrite(file, data, options);
    }) as typeof fs.writeFileSync;

    assert.equal(readStore().canvases[0]?.name, "今天");
    assert.equal(readSecrets().google?.calendar?.access_token, "tok");
    await mutate((store) => {
      store.canvases[0].name = "只在内存";
    });
    assert.equal(readStore().canvases[0]?.name, "只在内存");
    assert.equal(readSecrets().google?.calendar?.access_token, "tok");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("a writable data directory still stores the board and tokens on disk", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "canvas-disk-"));
    process.env.DATA_DIR = dir;
    try {
      disconnectGoogle("calendar");
      const secrets = JSON.parse(fs.readFileSync(path.join(dir, "secrets.json"), "utf8")) as {
        google?: unknown;
      };
      assert.deepEqual(secrets, {});
      const data = readStore();
      assert.equal(data.canvases[0]?.name, "今天");
      assert.equal(fs.existsSync(path.join(dir, "store.json")), true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("token writes do not mkdir when the data directory is missing with ENOENT", () => {
    const dir = path.join(os.tmpdir(), `canvas-secrets-${process.pid}-${Date.now()}`);
    process.env.DATA_DIR = dir;
    fs.mkdirSync = ((target: fs.PathLike, options?: fs.MakeDirectoryOptions) => {
      if (path.resolve(String(target)) === path.resolve(dir)) {
        const error = new Error(
          `ENOENT: no such file or directory, mkdir '${dir}'`,
        ) as NodeJS.ErrnoException;
        error.code = "ENOENT";
        error.syscall = "mkdir";
        error.path = dir;
        throw error;
      }
      return originalMkdir(target, options);
    }) as typeof fs.mkdirSync;

    disconnectGoogle("calendar");
    assert.deepEqual(readSecrets(), {});
    assert.equal(fs.existsSync(path.join(dir, "secrets.json")), false);
  });
});
