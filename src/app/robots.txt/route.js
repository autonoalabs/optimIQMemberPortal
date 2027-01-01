export async function GET() {
  return new Response('User-agent: *\nDisallow: /api/\nDisallow: /login\nDisallow: /forgot-password\nDisallow: /reset-password\nDisallow: /change-password\nDisallow: /forbidden\n', {
    headers: { 'Content-Type': 'text/plain' },
  });
}
