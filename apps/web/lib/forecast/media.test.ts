import test from "node:test";
import assert from "node:assert/strict";
import { mediaRange } from "../media.ts";

test("Riproduzione MP4 completa, intervalli e richieste di coda", () => {
  assert.deepEqual(mediaRange(null, 500), {start:0, end:499});
  assert.deepEqual(mediaRange("bytes=0-1", 500), {start:0, end:1});
  assert.deepEqual(mediaRange("bytes=255-", 500), {start:255, end:499});
  assert.deepEqual(mediaRange("bytes=55-500", 500), {start:55, end:499});
  assert.deepEqual(mediaRange("bytes=-12", 500), {start:488, end:499});
  for (const bad of ["bytes=500-", "bytes=-0", "bytes=9-8", "bytes=0-1,4-5","bytes=-"]) {
    assert.equal(mediaRange(bad,500),null);
  }
});
