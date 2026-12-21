const state = {
  session: null,
  profile: null,
  settings: {},
  recovery: !1,
  ready: !1,
};

const hasRole = (...a) =>
  !!state.profile && a.some((n) => state.profile.roles.includes(n));

export { state, hasRole };
