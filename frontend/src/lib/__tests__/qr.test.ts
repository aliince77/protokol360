import test from "node:test";
import assert from "node:assert/strict";
import { generateQrMatrix, generateQrSvgPath } from "../qr.ts";

test("generateQrMatrix produces valid finder patterns for otpauth URI", () => {
  const uri =
    "otpauth://totp/Protokol360%3Aadmin%40protokol360.com?secret=2ONEC47CP7EJFLCMUPD7MQLJ7UQFGQW5&issuer=Protokol360&digits=6&period=30";
  const qr = generateQrMatrix(uri);

  assert.ok(qr.size >= 21 && qr.size <= 57);
  assert.equal(qr.modules.length, qr.size);

  // Top-left finder pattern 7x7 outer border must be dark
  for (let i = 0; i < 7; i++) {
    assert.equal(qr.modules[0][i], true);
    assert.equal(qr.modules[6][i], true);
    assert.equal(qr.modules[i][0], true);
    assert.equal(qr.modules[i][6], true);
  }
  // Center 3x3 of top-left finder must be dark
  assert.equal(qr.modules[3][3], true);
  // White separator around top-left finder
  assert.equal(qr.modules[1][1], false);

  const svg = generateQrSvgPath(uri);
  assert.equal(svg.size, qr.size);
  assert.ok(svg.path.startsWith("M0,0h1v1h-1z"));
});
