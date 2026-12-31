// Address of the free demo proxy (see worker/). Empty means demo mode is off and visitors use their own key.
export const DEMO_URL = "https://ai-for-it-proxy.araiaiml.workers.dev";
// Web client ID from Google Cloud Console (APIs & Services, Credentials). It is public by design.
// Empty means sign-in is off. When set, the Worker must also have GOOGLE_CLIENT_ID and REQUIRE_LOGIN = "true".
export const GOOGLE_CLIENT_ID = "66705169775-0ss3rop5u7tlhvgucjgsu995vh4jprbk.apps.googleusercontent.com";
