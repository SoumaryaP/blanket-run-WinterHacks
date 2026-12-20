# Blanket Run

Blanket Run is a React application for coordinating winter-relief work, including household surveys, beneficiary verification, staff access, and inventory.

## Run locally

Requirements: Node.js compatible with Vite 8 and npm.

1. Install dependencies:

   ```sh
   npm ci
   ```

2. Copy `.env.example` to `.env.local` and set the values for your environment. On Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   On macOS or Linux:

   ```sh
   cp .env.example .env.local
   ```

3. Start the development server:

   ```sh
   npm run dev
   ```

   Open the local URL printed by Vite.

## Sign-in and test accounts

Staff sign-in uses AWS Cognito in the `ap-south-1` region and the configured API. There is no built-in demo username or password. Ask the Cognito/API administrator to create a dedicated **non-production test account** with the access needed for the flows you want to test. Use that account on the sign-in page; a temporary Cognito password may require you to set a new password at first sign-in.

Do not use production staff accounts for testing, and do not commit or publish passwords. Share temporary credentials only through an approved private channel. The `VITE_` settings are included in the browser app at build time, so they must not contain secrets. `.env.local` is ignored by Git.

## Configuration

- `VITE_SURVEY_CLIENT_ID`: Cognito app client ID. The app client must allow the `USER_PASSWORD_AUTH` flow.
- `VITE_SURVEY_API`: API Gateway base URL for the matching environment, in the form `https://<api-id>.execute-api.ap-south-1.amazonaws.com`.

The app's sign-in requires both settings. Configure the API and Cognito account in the same environment.

## Checks

```sh
npm run lint
npm run build
node --test
```
