export const testSite = new URL(process.env.PORTFOLIO_TEST_URL || 'http://127.0.0.1:4173/').href.replace(/\/?$/, '/');
export const testOrigin = new URL(testSite).origin;
export const testBase = new URL(testSite).pathname;
export const testUrl = (path = '') => new URL(path.replace(/^\//, ''), testSite).href;
