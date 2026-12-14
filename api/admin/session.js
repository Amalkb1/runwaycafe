import { isAdminRequest } from "../../server/auth.js";

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed." });
  }
  if (!isAdminRequest(request)) {
    return response.status(401).json({ authenticated: false });
  }
  return response.status(200).json({ authenticated: true });
}
