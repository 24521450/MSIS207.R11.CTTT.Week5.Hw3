const rejectedTokens = new Set([
  'auth/argument-error', 'auth/id-token-expired', 'auth/id-token-revoked',
  'auth/invalid-id-token', 'auth/user-disabled', 'auth/user-not-found',
]);

export function requireFirebaseUser(verifyToken) {
  return async (request, response, next) => {
    const match = request.get('authorization')?.match(/^Bearer ([^\s]+)$/i);
    if (!match) return response.status(401).json({ error: 'Cần đăng nhập.' });

    try {
      request.account = await verifyToken(match[1]);
    } catch (error) {
      if (!rejectedTokens.has(error.code)) return next(error);
      return response.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    }

    if (!request.account?.uid) return response.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    next();
  };
}
