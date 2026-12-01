import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, test } from "node:test";
import { disconnectGoogle, readSecrets } from "../src/server/google";
import { mutate, readStore } from "../src/server/store";

const originalMkdir = fs.mkdirSync;
const originalDataDir = process.env.DATA_DIR;

describe("unwritable data directory", { concurrency: false }, () => {
  afterEach(() => {
    fs.mkdirSync = originalMkdir;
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

  test("a read-only parent directory still seeds demo canvases", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "canvas-ro-"));
    fs.chmodSync(parent, 0o555);
    const dir = path.join(parent, "data");
    process.env.DATA_DIR = dir;
    try {
      const data = readStore();
      assert.equal(data.canvases[0]?.name, "今天");
      assert.ok(data.canvases.some((canvas) => canvas.name === "周报草稿"));
      assert.equal(fs.existsSync(dir), false);
    } finally {
      fs.chmodSync(parent, 0o755);
      fs.rmSync(parent, { recursive: true, force: true });
    }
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
