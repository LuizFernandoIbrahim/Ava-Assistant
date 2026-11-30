import "dotenv/config";
import { Provider as lti } from "ltijs";
import jwt from "jsonwebtoken";
import { resolveRole } from "./lib/resolveRole.js";
import { resolveUserPicture } from "./lib/userPicture.js";

const IS_PRODUCTION = process.env.NODE_ENV === "production";

function extractCourseDisplayName(title) {
  if (!title) return title;
  const underscoreIndex = title.indexOf("_");
  const name = underscoreIndex === -1 ? title : title.slice(0, underscoreIndex);
  return name.trim();
}

lti.setup(
  process.env.LTI_SIGNING_KEY,
  { url: process.env.MONGO_URL },
  {
    appRoute: "/lti/launch",
    loginRoute: "/lti/login",
    keysetRoute: "/lti/keys",
    cookies: IS_PRODUCTION
      ? { secure: true, sameSite: "None" }
      : { secure: false, sameSite: "" },

    devMode: !IS_PRODUCTION,
  }
);

lti.onConnect(async (token, req, res) => {

  const role = resolveRole(token);

  const contextId = token.platformContext.context?.id;

  const contextLabel = extractCourseDisplayName(token.platformContext.context?.title);
  const sub = token.user;
  const name = token.userInfo?.name;
  const email = token.userInfo?.email;
  const picture = await resolveUserPicture({
    moodleUrl: process.env.MOODLE_URL,
    userId: sub,
    claimPicture: token.userInfo?.picture,
  });
  if (!IS_PRODUCTION) console.log(`[LTI] foto de perfil: ${picture ? "encontrada" : "sem foto (iniciais)"}`);

  const sessionToken = jwt.sign(
    { sub, name, email, picture, role, contextId, contextLabel },
    process.env.SESSION_JWT_SECRET,
    { expiresIn: "4h" }
  );

  res.cookie("ava_session", sessionToken, {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: "Lax",
    maxAge: 4 * 60 * 60 * 1000,
  });

  return res.redirect(process.env.NEXT_APP_URL);
});

await lti.deploy({ port: process.env.PORT || 4000 });

try {
  const moodleUrl = process.env.MOODLE_URL;
  await lti.registerPlatform({
    url: moodleUrl,
    name: "Moodle",
    clientId: process.env.LTI_CLIENT_ID,
    authenticationEndpoint: `${moodleUrl}/mod/lti/auth.php`,
    accesstokenEndpoint: `${moodleUrl}/mod/lti/token.php`,
    authConfig: {
      method: "JWK_SET",
      key: `${moodleUrl}/mod/lti/certs.php`,
    },
  });
  console.log(`Plataforma registrada: ${moodleUrl}`);
} catch (err) {
  console.log("Aviso ao registrar plataforma (pode já estar registrada):", err.message);
}
