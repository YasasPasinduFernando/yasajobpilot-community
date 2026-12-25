import { buildClearCookieHeader } from '../../../../src/lib/auth';

export const onRequestPost: PagesFunction = async () => {
  return new Response(
    JSON.stringify({ success: true, data: { message: 'Signed out successfully' } }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': buildClearCookieHeader(),
      },
    }
  );
};
