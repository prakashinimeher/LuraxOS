import { handleApiRequest } from '../../server/apiHandlers.js';

export default async function handler(
  req: Request,
  context: { ip?: string }
): Promise<Response> {
  return handleApiRequest(req, context?.ip);
}
