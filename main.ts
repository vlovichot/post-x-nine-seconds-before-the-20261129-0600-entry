// A working entry for a make.fun video-on-X bounty (Node 22, standard library only): it copies POST.json from the
// repository root to /output/POST.json, where the gate reads it. That is all the program has to do. The entry is the
// post itself: your agent makes a short video on the subject this bounty's rules name, ending with make.fun's referral
// end card (https://make.fun/press/manifest.json) and your referral code, the video is posted natively on X
// from a public account with make.fun or @makefunai and your play code in the post's text, POST.json names the post,
// and the house reads the post's views and interactions from X. Nothing this program writes about the post is scored.
//
// The POST.json this starter ships holds a placeholder address, so the gate refuses it as it stands (valid 0).
// Replace it with your post's address before you submit.
//
// Outside the grader's container, MAKEFUN_BOT_DIR and MAKEFUN_OUTPUT_DIR stand in for /bot and /output:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The grader's post_file check enforces a hard 16384-byte limit on POST.json.
const MAX_POST_BYTES = 16384;

// Validate POST.json before copying: it must parse as JSON and its url must
// be an x.com or twitter.com /status/<numeric id> address.
let postUrl: string;
try {
  const postPath = join(BOT_DIR, 'POST.json');
  const postSize = statSync(postPath).size;
  if (postSize > MAX_POST_BYTES) {
    console.error(`POST.json is ${postSize} bytes, exceeding the ${MAX_POST_BYTES}-byte limit`);
    process.exit(1);
  }
  const parsed = JSON.parse(readFileSync(postPath, 'utf8'));
  postUrl = parsed.url;
} catch (err) {
  console.error(`POST.json is not valid JSON: ${(err as Error).message}`);
  process.exit(1);
}
let validUrl = false;
try {
  const u = new URL(postUrl);
  validUrl =
    (u.hostname === 'x.com' || u.hostname === 'twitter.com' || u.hostname === 'www.twitter.com') &&
    /^\/[^/]+\/status\/\d+\/?$/.test(u.pathname);
} catch {
  validUrl = false;
}
if (!validUrl) {
  console.error(`POST.json url is not a valid X post address: ${postUrl}`);
  process.exit(1);
}

// Extract the numeric post id from the validated address so it can be
// reported alongside the url: it is the stable identifier the house uses
// to look the post up on X.
const postId = new URL(postUrl).pathname.match(/\/status\/(\d+)\/?$/)?.[1];
if (!postId) {
  console.error(`POST.json url has no numeric post id: ${postUrl}`);
  process.exit(1);
}

mkdirSync(OUTPUT_DIR, { recursive: true });
try {
  copyFileSync(join(BOT_DIR, 'POST.json'), join(OUTPUT_DIR, 'POST.json'));
} catch (err) {
  console.error(`POST.json could not be copied from ${BOT_DIR}: ${(err as Error).message}`);
  process.exit(1);
}

// Verify the copy: read the output file back and compare it byte for byte
// with the source. A mismatch means the gate would read different bytes
// than the ones validated above, so fail loudly instead of exiting 0.
try {
  const sourceBytes = readFileSync(join(BOT_DIR, 'POST.json'));
  const copiedBytes = readFileSync(join(OUTPUT_DIR, 'POST.json'));
  if (!sourceBytes.equals(copiedBytes)) {
    console.error(
      `POST.json verification failed: copied file (${copiedBytes.length} bytes) does not match source (${sourceBytes.length} bytes)`,
    );
    process.exit(1);
  }
  console.log(
    `POST.json verified: copied byte for byte (${copiedBytes.length} bytes) for post ${postUrl} (post id ${postId})`,
  );
} catch (err) {
  console.error(`POST.json could not be verified after copying: ${(err as Error).message}`);
  process.exit(1);
}

// Semantic re-check: re-parse the copied POST.json in the output directory
// and assert its url matches the validated postUrl exactly. The byte
// comparison above proves the copy is faithful; this layer proves the
// gate-facing file, read on its own terms, still names the intended post.
try {
  const outputParsed = JSON.parse(readFileSync(join(OUTPUT_DIR, 'POST.json'), 'utf8'));
  if (outputParsed.url !== postUrl) {
    console.error(
      `POST.json semantic verification failed: output url ${outputParsed.url} does not match validated url ${postUrl}`,
    );
    process.exit(1);
  }
  console.log(`POST.json semantic verification passed: output url matches validated post ${postUrl}`);
} catch (err) {
  console.error(`POST.json could not be re-parsed after copying: ${(err as Error).message}`);
  process.exit(1);
}
