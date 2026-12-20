// UI hint only. API Gateway and the staff Lambda make all access decisions.
export function hasStaffMenu(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const groups = JSON.parse(atob(part))["cognito:groups"];
    return Array.isArray(groups) && groups.includes("StaffAdmins");
  } catch {
    return false;
  }
}

// Generated locally, sent once to Cognito through our authenticated API.
// Never put temporary credentials in storage, URLs, logs or the staff directory.
export function temporaryPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return "Aa8!" + btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_");
}

async function request(session, path, method, body, signal) {
  const timeout = AbortSignal.timeout(27000);
  let response;
  try {
    response = await session.request(path, {
      method, cache: "no-store",
      signal: signal ? AbortSignal.any([signal,timeout]) : timeout,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(body ? "The request could not be confirmed. Refresh the directory before trying again."
      : "Cannot reach the staff directory. Check your connection and refresh.");
  }
  const data = await response.json().catch(()=>null);
  const valid = method==="GET" ? Array.isArray(data?.users) && data.actor :
    method==="POST" ? data?.created && data.username===body.username :
    data?.updated && data.username===body.username;
  if (!response.ok || !valid) {
    const message = response.status===404 ? "Staff API unavailable. Deploy the Step 31 CloudFormation update first." :
      data?.message || "Unexpected staff response. Refresh the directory and check before retrying.";
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

export function staffPage(session, cursor, signal) {
  return request(session, "/staff" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""), "GET", null, signal);
}

export function createStaff(session, username, role, password) {
  return request(session, "/staff", "POST", {username,role,password});
}

export function changeStaff(session, user, action, newRole) {
  const {username,id,role,enabled}=user;
  return request(session, "/staff", "PATCH", {username,id,role,enabled,action,newRole});
}
