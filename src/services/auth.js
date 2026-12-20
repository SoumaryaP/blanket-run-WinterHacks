import { hasStaffMenu } from "./staff";
import {
  CognitoIdentityProviderClient,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
  RevokeTokenCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { createAuth } from "./session";

const ClientId = import.meta.env.VITE_SURVEY_CLIENT_ID?.trim();
const api = import.meta.env.VITE_SURVEY_API?.trim().replace(/\/+$/, "");
export const configured = Boolean(ClientId && /^[a-z0-9]+$/.test(ClientId) &&
  /^https:\/\/[a-z0-9]+\.execute-api\.ap-south-1\.amazonaws\.com$/.test(api));
const client = new CognitoIdentityProviderClient({ region: "ap-south-1" });
const send = command => client.send(command, { abortSignal: AbortSignal.timeout(15000) });

const provider = {
  async login(username, password, challenge) {
    const command = challenge
      ? new RespondToAuthChallengeCommand({
          ClientId, Session: challenge.session, ChallengeName: "NEW_PASSWORD_REQUIRED",
          ChallengeResponses: { USERNAME: challenge.username, NEW_PASSWORD: password },
        })
      : new InitiateAuthCommand({
          ClientId, AuthFlow: "USER_PASSWORD_AUTH",
          AuthParameters: { USERNAME: username, PASSWORD: password },
        });
    const result = await send(command);
    if (result.ChallengeName === "NEW_PASSWORD_REQUIRED") {
      return { challenge: {
        session: result.Session,
        username: result.ChallengeParameters?.USER_ID_FOR_SRP || username,
      } };
    }
    if (!result.AuthenticationResult) throw new Error("This account requires another sign-in step. Contact your NGO administrator.");
    return result.AuthenticationResult;
  },
  async refresh(token) {
    const result = await send(new InitiateAuthCommand({
      ClientId, AuthFlow: "REFRESH_TOKEN_AUTH", AuthParameters: { REFRESH_TOKEN: token },
    }));
    return result.AuthenticationResult;
  },
  revoke: Token => send(new RevokeTokenCommand({ ClientId, Token })),
};

export const auth = createAuth({
  provider, api, showStaff: hasStaffMenu, storage: () => window.sessionStorage, key: "blanketrun.staff." + ClientId,
});

// Restore once, even when React StrictMode mounts the app twice.
if (configured && !window.location.hash.startsWith("#pass=")) void auth.restore();

