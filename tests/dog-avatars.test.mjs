import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DOG_AVATARS,
  findDogAvatarByUrl,
  isValidDogAvatarUrl,
} from "../src/lib/dog-avatars.ts";

test("all curated dog avatars have unique IDs/URLs and exist on disk", () => {
  assert.ok(DOG_AVATARS.length >= 190, "Expected at least 190 pure dog pixel avatars");
  const animatedCount = DOG_AVATARS.filter((d) => d.animated).length;
  assert.ok(animatedCount >= 100, "Expected at least 100 animated dog GIFs");
  const rpgCount = DOG_AVATARS.filter((d) => d.group === "rpg").length;
  assert.ok(rpgCount >= 85, "Expected at least 85 Pixel RPG dog avatars");

  const ids = new Set();
  const urls = new Set();

  for (const dog of DOG_AVATARS) {
    assert.ok(!ids.has(dog.id), `Duplicate dog avatar id: ${dog.id}`);
    assert.ok(!urls.has(dog.url), `Duplicate dog avatar url: ${dog.url}`);
    ids.add(dog.id);
    urls.add(dog.url);

    const diskPath = path.join(process.cwd(), "public", dog.url.replace(/^\//, ""));
    assert.ok(fs.existsSync(diskPath), `Missing dog avatar file: ${diskPath}`);
    assert.equal(isValidDogAvatarUrl(dog.url), true);
    assert.equal(findDogAvatarByUrl(dog.url)?.id, dog.id);
  }
});

test("isValidDogAvatarUrl allows null/empty and rejects arbitrary or external URLs", () => {
  assert.equal(isValidDogAvatarUrl(null), true);
  assert.equal(isValidDogAvatarUrl(""), true);
  assert.equal(isValidDogAvatarUrl("https://evil.example.com/dog.png"), false);
  assert.equal(isValidDogAvatarUrl("/assets/pixel/avatars/dogs/../../etc/passwd"), false);
  assert.equal(isValidDogAvatarUrl("javascript:alert(1)"), false);
});
