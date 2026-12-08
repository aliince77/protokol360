import assert from "node:assert/strict";
import test from "node:test";
import { formatPhoneInput, formatPhoneNumber } from "../phone.ts";
import { normalizeTurkishTitle, normalizeTurkishUpper } from "../text.ts";
import {
  canManageOperationsRole,
  canManageUsersRole,
  isInstitutionAdminRole,
  isSystemAdminRole,
} from "../rbac.ts";
import { isThemeId, THEME_OPTIONS } from "../theme.ts";

test("formatPhoneInput progressively formats GSM and landline numbers", () => {
  assert.equal(formatPhoneInput("0532"), "0 (532");
  assert.equal(formatPhoneInput("05321"), "0 (532) 1");
  assert.equal(formatPhoneInput("05321234567"), "0 (532) 123 45 67");
  assert.equal(formatPhoneInput("02522141422"), "0 (252) 214 14 22");
  assert.equal(formatPhoneNumber("  5321234567  "), "0 (532) 123 45 67");
});

test("Turkish text normalization trims whitespace and handles I/İ correctly", () => {
  assert.equal(normalizeTurkishTitle("  ahmet   ince "), "Ahmet İnce");
  assert.equal(normalizeTurkishUpper("  menteşe kaymakamlığı  "), "MENTEŞE KAYMAKAMLIĞI");
});

test("RBAC role helpers grant Kurum Sistem Admini parity with Kurum Yöneticisi", () => {
  assert.equal(isSystemAdminRole("Sistem Yöneticisi"), true);
  assert.equal(isSystemAdminRole("Kurum Sistem Admini"), false);

  assert.equal(isInstitutionAdminRole("Kurum Yöneticisi"), true);
  assert.equal(isInstitutionAdminRole("Kurum Sistem Admini"), true);
  assert.equal(isInstitutionAdminRole("Özel Kalem"), false);

  assert.equal(canManageUsersRole("Kurum Sistem Admini"), true);
  assert.equal(canManageUsersRole("Özel Kalem"), false);

  assert.equal(canManageOperationsRole("Kurum Sistem Admini"), true);
  assert.equal(canManageOperationsRole("Özel Kalem"), true);
  assert.equal(canManageOperationsRole("Personel"), false);
  assert.equal(canManageOperationsRole(null), false);
});

test("theme options include light, dark, and 3 additional themes", () => {
  assert.equal(THEME_OPTIONS.length, 5);
  assert.equal(isThemeId("light"), true);
  assert.equal(isThemeId("dark"), true);
  assert.equal(isThemeId("ocean"), true);
  assert.equal(isThemeId("emerald"), true);
  assert.equal(isThemeId("amber"), true);
  assert.equal(isThemeId("invalid-theme"), false);
});
