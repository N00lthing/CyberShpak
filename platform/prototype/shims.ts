// Браузер не дає сторінці читати й писати заголовки cookie, тож у прототипі cookie лежать у пам'яті.
import type { Context, MiddlewareHandler } from 'hono';
export const jar = new Map<string, string>();
export const getCookie = (_c: Context, name: string) => jar.get(name);
export const setCookie = (_c: Context, name: string, value: string) => void jar.set(name, value);
export const deleteCookie = (_c: Context, name: string) => void jar.delete(name);
/** Захист від чужих сайтів прототипу не потрібен: він нікуди нічого не надсилає. */
const pass = (): MiddlewareHandler => (_c, next) => next();
export { pass as csrf, pass as secureHeaders, pass as bodyLimit };
