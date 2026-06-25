import JSEncrypt from "jsencrypt";

/** 绑定 API Key 接口使用的 RSA 公钥（可通过 env 覆盖） */
const HB_BIND_API_KEY_RSA_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAmrH0cE85bWWGCqgUpWng
azQ3RbzAUrFPOInJ4nOBFwej2Vzzw7ZHkpGmwCPnrhaNSVrHg7FR9vhNKUwm1a6p
/kFi6qJ/YcnqIfFBcHKmyxPBSRiVu5MejGCA9p3b5ai79Au+taiBe9YyBcxu+j9R
7++fJ07uiDDw9HKtZRdy5kq0uzgOvdlF3QFr7obSXncmaSOxCVbCNkuYbjhbYCpM
Y0zD/Rd0cqg0UQHb8GNuS1m3+0rYT6R8VMnsAEmpFQATfpHGDp5xWbGeu8q1qw/6
r2ed1kS5SZq9wJNBYms5XWfj+xLq+BpDrO/p4N3pYdQRvFGR8KnayhNJ/pOUQ15g
yQIDAQAB
-----END PUBLIC KEY-----`;

/** PKCS#1 v1.5 + 2048-bit RSA 单次明文上限（字节） */
const RSA_2048_PKCS1_MAX_BYTES = 245;

let cachedPublicKey = "";
let cachedEncrypt: JSEncrypt | null = null;

const readHbBindApiKeyRsaPublicKey = (): string => {
  const fromEnv =
    import.meta.env.VITE_APP_HB_BIND_API_KEY_RSA_PUBLIC_KEY?.trim();
  return fromEnv || HB_BIND_API_KEY_RSA_PUBLIC_KEY;
};

const getHbBindApiKeyEncryptor = (): JSEncrypt => {
  const publicKey = readHbBindApiKeyRsaPublicKey();
  if (!cachedEncrypt || cachedPublicKey !== publicKey) {
    cachedEncrypt = new JSEncrypt();
    cachedEncrypt.setPublicKey(publicKey);
    cachedPublicKey = publicKey;
  }
  return cachedEncrypt;
};

/** 使用服务端公钥加密 API Key，供 `/api/v1/hb/user/bind-api-key` 使用 */
export function encryptHbApiKeyForBind(apiKey: string): string {
  if (new TextEncoder().encode(apiKey).byteLength > RSA_2048_PKCS1_MAX_BYTES) {
    throw new Error("API Key 过长，无法完成加密绑定");
  }

  const encrypted = getHbBindApiKeyEncryptor().encrypt(apiKey);
  if (!encrypted) {
    throw new Error("API Key 加密失败，请稍后重试");
  }
  return encrypted;
}
