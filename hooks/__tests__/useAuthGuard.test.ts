jest.mock('../../contexts/AuthContext', () => ({
  useAuth: jest.fn(() => ({
    currentUser: null,
    loading: true,
    systemRole: null,
    tenantEnabled: false,
    clientViewerOf: undefined,
  })),
}));

jest.mock('next/router', () => ({
  useRouter: jest.fn(() => ({
    pathname: '/',
    asPath: '/',
    push: jest.fn(),
  })),
}));

describe('useAuthGuard', () => {
  it('should be defined', () => {
    const { useAuthGuard } = require('../useAuthGuard');
    expect(useAuthGuard).toBeDefined();
    expect(typeof useAuthGuard).toBe('function');
  });
});
