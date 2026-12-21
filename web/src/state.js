const state = {
  session: null,
  profile: null,
  settings: {},
  recovery: !1,
  mfa: null, // { current, next } assurance level, PRD ADM-06
  ready: !1,
};

const hasRole = (...a) =>
  !!state.profile && a.some((n) => state.profile.roles.includes(n));

export { state, hasRole };
