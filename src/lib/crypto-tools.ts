export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";
const NUMS = "0123456789";
const SYMS = "!@#$%^&*()-_=+[]{}|;:,.<>?";
const AMBIGUOUS = /[Il1O0o]/g;

export function generateSecurePassword(options: PasswordOptions): {
  value: string;
  entropyBits: number;
  strengthLabel: "Weak" | "Fair" | "Strong" | "Vault";
} {
  let charset = "";
  if (options.uppercase) charset += UPPER;
  if (options.lowercase) charset += LOWER;
  if (options.numbers) charset += NUMS;
  if (options.symbols) charset += SYMS;

  if (options.excludeAmbiguous) {
    charset = charset.replace(AMBIGUOUS, "");
  }

  if (!charset) {
    charset = LOWER;
  }

  const length = Math.max(8, Math.min(128, options.length));
  const randomBytes = new Uint32Array(length);
  crypto.getRandomValues(randomBytes);

  let value = "";
  for (let i = 0; i < length; i++) {
    value += charset[randomBytes[i] % charset.length];
  }

  const entropyBits = Math.round(length * Math.log2(charset.length));
  let strengthLabel: "Weak" | "Fair" | "Strong" | "Vault" = "Weak";
  if (entropyBits >= 100) strengthLabel = "Vault";
  else if (entropyBits >= 72) strengthLabel = "Strong";
  else if (entropyBits >= 50) strengthLabel = "Fair";

  return { value, entropyBits, strengthLabel };
}
