import {
  ConnectTimeoutError,
  InvalidResponseCompositeError,
  InvalidResponseError,
  InvalidSchemaNameError,
  InvalidUniqueIdError,
  PremiumFeatureError,
  SchemaDecodeError,
  SignAPIError,
  SignatureRateLimitError,
  UserOfflineError,
} from 'tiktok-live-connector';
import type { ProviderError } from '@livearena/shared';

export interface ClassifiedError extends ProviderError {
  retryable: boolean;
}

const NETWORK_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ECONNABORTED',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
]);

function chain(err: unknown): unknown[] {
  const out: unknown[] = [];
  let cur: unknown = err;
  for (let i = 0; cur && i < 5; i++) {
    out.push(cur);
    const c = cur as { cause?: unknown; requestErr?: unknown; errors?: unknown[] };
    if (Array.isArray(c.errors)) out.push(...c.errors);
    cur = c.cause ?? c.requestErr;
  }
  return out;
}

function errText(err: unknown): string {
  if (err instanceof Error) return `${err.constructor.name}: ${err.message}`;
  return String(err);
}

/** Phân loại lỗi kết nối TikTok thành mã + thông điệp tiếng Việt + có nên thử lại không. */
export function classifyError(err: unknown): ClassifiedError {
  const detail = errText(err).slice(0, 500);
  const all = chain(err);
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();

  if (err instanceof InvalidUniqueIdError) {
    return {
      code: 'invalid_username',
      message: 'Username không hợp lệ. Hãy nhập đúng tên sau dấu @.',
      detail,
      retryable: false,
    };
  }
  if (err instanceof UserOfflineError) {
    return {
      code: 'not_live',
      message: 'Người dùng này hiện không phát LIVE. Hãy bắt đầu live trên TikTok rồi bấm Kết nối lại.',
      detail,
      retryable: false,
    };
  }
  if (err instanceof SignatureRateLimitError) {
    return {
      code: 'rate_limited',
      message: 'Sign server đang giới hạn tần suất. Đợi vài phút hoặc thêm SIGN_API_KEY vào file .env.',
      detail,
      retryable: true,
    };
  }
  if (err instanceof PremiumFeatureError || err instanceof SignAPIError) {
    if (all.some(isNetwork)) return networkError(detail);
    return {
      code: 'sign_error',
      message: 'Sign server lỗi hoặc từ chối yêu cầu. Kiểm tra SIGN_API_KEY / SIGN_API_BASE_URL trong .env.',
      detail,
      retryable: true,
    };
  }
  if (
    err instanceof InvalidResponseCompositeError ||
    (err instanceof InvalidResponseError && msg.includes('room id'))
  ) {
    return {
      code: 'user_not_found',
      message:
        'Không tìm thấy phòng LIVE của username này. Kiểm tra lại username (có thể TikTok đang chặn tạm thời).',
      detail,
      retryable: false,
    };
  }
  if (err instanceof ConnectTimeoutError || all.some(isNetwork)) return networkError(detail);
  if (
    err instanceof SchemaDecodeError ||
    err instanceof InvalidSchemaNameError ||
    err instanceof InvalidResponseError ||
    msg.includes('unexpected server response') ||
    msg.includes('handshake')
  ) {
    return {
      code: 'protocol',
      message:
        'TikTok có thể đã đổi giao thức (lỗi handshake bất thường). Hãy cập nhật thư viện: pnpm --filter @livearena/server up tiktok-live-connector',
      detail,
      retryable: true,
    };
  }
  return {
    code: 'unknown',
    message: 'Lỗi không xác định khi kết nối TikTok. Xem log server để biết chi tiết.',
    detail,
    retryable: true,
  };
}

function isNetwork(e: unknown): boolean {
  const code = (e as { code?: unknown })?.code;
  if (typeof code === 'string' && NETWORK_CODES.has(code)) return true;
  const name = (e as { name?: unknown })?.name;
  return name === 'RequestError' || name === 'TimeoutError';
}

function networkError(detail: string): ClassifiedError {
  return {
    code: 'network',
    message: 'Lỗi mạng: không kết nối được tới TikTok. Kiểm tra Internet; hệ thống sẽ tự thử lại.',
    detail,
    retryable: true,
  };
}
