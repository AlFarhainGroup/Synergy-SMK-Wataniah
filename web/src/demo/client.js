import { DEMO_USER_ID, db } from "./data.js";

const nowIso = () => new Date().toISOString();

const uuid = () => crypto.randomUUID();

const num = (a) => Number(a || 0);

let refCounter = 100;

const nextRef = (a, n) => `${a}-2026-${String(++refCounter).padStart(n, "0")}`;

const fail = (a) => {
  throw new Error(a);
};

let demoSession = null;

const isSignedIn = () => !!demoSession;

const myRoles = () =>
  demoSession
    ? db.admin_users.find((a) => a.user_id === DEMO_USER_ID).roles
    : [];

const iHaveRole = (...a) => myRoles().some((n) => a.includes(n));

function fundOf(a, n) {
  const t = db.transactions.filter(
      (d) =>
        d.status === "diluluskan" &&
        d.project_id === a &&
        (!n || d.phase_id === n),
    ),
    e = (d) => t.filter(d).reduce((u, c) => u + num(c.amount), 0),
    i = e((d) => d.txn_type === "kutipan"),
    o =
      e((d) => d.txn_type === "komitmen") -
      e((d) => d.txn_type === "bayar_komitmen"),
    l = e((d) => ["perbelanjaan", "bayar_komitmen"].includes(d.txn_type));
  return {
    kutipan: i,
    komitmen: o,
    perbelanjaan: l,
    baki: i - l - o,
  };
}

const publicProjects = () => db.projects.filter((a) => a.is_public);

const demoViews = {
  public_project_summary: () =>
    publicProjects().map((a) => ({
      ...a,
      ...fundOf(a.id),
      bil_transaksi: db.transactions.filter(
        (n) => n.project_id === a.id && n.status === "diluluskan",
      ).length,
    })),
  public_phase_summary: () =>
    db.project_phases
      .filter((a) => publicProjects().some((n) => n.id === a.project_id))
      .map((a) => ({
        ...a,
        phase_id: a.id,
        ...fundOf(a.project_id, a.id),
      })),
  public_source_summary: () => {
    const a = {};
    for (const n of db.transactions)
      if (n.status === "diluluskan" && n.txn_type === "kutipan") {
        const t = n.project_id + n.source_category;
        (a[t] ??
          (a[t] = {
            project_id: n.project_id,
            source_category: n.source_category,
            jumlah: 0,
            bil: 0,
          }),
          (a[t].jumlah += num(n.amount)),
          a[t].bil++);
      }
    return Object.values(a);
  },
  public_transactions: () =>
    db.transactions
      .filter((a) => ["diluluskan", "dibatalkan"].includes(a.status))
      .map((a) => {
        var t;
        const n = db.projects.find((e) => e.id === a.project_id) || {};
        return {
          ref_no: a.ref_no,
          project_id: a.project_id,
          project_name: n.name,
          project_slug: n.slug,
          phase_no:
            ((t = db.project_phases.find((e) => e.id === a.phase_id)) == null
              ? void 0
              : t.phase_no) ?? null,
          txn_type: a.txn_type,
          source_category: a.source_category,
          amount: a.amount,
          txn_date: a.txn_date,
          public_note: a.public_note,
          status: a.status,
          approved_at: a.reviewed_at,
          void_reason: a.void_reason,
        };
      }),
  public_documents: () => db.documents.filter((a) => a.is_public),
  public_products: () => db.products.filter((a) => a.active),
  shop_report: () => {
    const a = db.orders.filter((n) =>
      ["dibayar", "sedia", "selesai"].includes(n.status),
    );
    return a.length
      ? [
          {
            bulan: "2026-12-01",
            bil_pesanan: a.length,
            hasil: a.reduce((n, t) => n + num(t.total), 0),
            kos: a.reduce((n, t) => n + num(t.cost_total), 0),
            lebihan: a.reduce(
              (n, t) => n + num(t.total) - num(t.cost_total),
              0,
            ),
          },
        ]
      : [];
  },
};

const tableRows = (a) =>
  demoViews[a] ? demoViews[a]() : db[a] || (db[a] = []);

class DemoQuery {
  constructor(n) {
    ((this.t = n),
      (this.op = "select"),
      (this.f = []),
      (this.ord = null),
      (this.lim = null),
      (this.one = !1),
      (this.cnt = !1),
      (this.headOnly = !1));
  }
  select(n, t = {}) {
    return (
      this.op === "select" &&
        ((this.cnt = !!t.count), (this.headOnly = !!t.head)),
      this
    );
  }
  eq(n, t) {
    return (this.f.push((e) => String(e[n]) === String(t)), this);
  }
  neq(n, t) {
    return (this.f.push((e) => String(e[n]) !== String(t)), this);
  }
  lt(n, t) {
    return (this.f.push((e) => e[n] != null && String(e[n]) < String(t)), this);
  }
  not(n, t, e) {
    if (t === "in") {
      const i = e.replace(/[()]/g, "").split(",");
      this.f.push((o) => !i.includes(String(o[n])));
    }
    return this;
  }
  order(n, { ascending: t = !0 } = {}) {
    return ((this.ord = [n, t]), this);
  }
  limit(n) {
    return ((this.lim = n), this);
  }
  maybeSingle() {
    return ((this.one = !0), this);
  }
  single() {
    return ((this.one = !0), this);
  }
  insert(n) {
    return ((this.op = "insert"), (this.p = n), this);
  }
  update(n) {
    return ((this.op = "update"), (this.p = n), this);
  }
  delete() {
    return ((this.op = "delete"), this);
  }
  then(n, t) {
    return this.run().then(n, t);
  }
  async run() {
    await new Promise((n) => setTimeout(n, 60));
    try {
      const n = tableRows(this.t),
        t = n.filter((e) => this.f.every((i) => i(e)));
      if (this.op === "select") {
        let e = t.map((i) => ({
          ...i,
        }));
        if (this.ord) {
          const [i, o] = this.ord;
          e.sort(
            (l, d) =>
              (String(l[i] ?? "") < String(d[i] ?? "") ? -1 : 1) * (o ? 1 : -1),
          );
        }
        return (
          this.lim && (e = e.slice(0, this.lim)),
          this.headOnly
            ? {
                data: null,
                count: t.length,
                error: null,
              }
            : {
                data: this.one ? (e[0] ?? null) : e,
                count: this.cnt ? t.length : null,
                error: null,
              }
        );
      }
      if (
        (isSignedIn() || fail("Anda tiada kebenaran untuk tindakan ini."),
        this.op === "insert")
      ) {
        for (const e of [].concat(this.p)) {
          const i = {
            id: uuid(),
            created_at: nowIso(),
            updated_at: nowIso(),
            ...e,
          };
          (this.t === "transactions" &&
            Object.assign(i, {
              ref_no: nextRef("TX", 6),
              created_by: DEMO_USER_ID,
              submitted_at: i.status === "menunggu" ? nowIso() : null,
            }),
            this.t === "documents" && (i.uploaded_by = DEMO_USER_ID),
            this.t === "complaint_actions" && (i.action_by = DEMO_USER_ID),
            db[this.t].push(i));
        }
        return {
          data: null,
          error: null,
        };
      }
      for (const e of t)
        (this.t === "transactions" &&
          !["draf", "menunggu"].includes(e.status) &&
          fail(
            "Rekod yang telah disemak tidak boleh diubah. Batalkan dan rekod semula jika perlu.",
          ),
          this.t === "projects" &&
            "budget" in (this.p || {}) &&
            num(this.p.budget) !== num(e.budget) &&
            !iHaveRole("ydp", "bendahari") &&
            fail("Hanya YDP atau Bendahari boleh menetapkan bajet projek."));
      if (this.op === "update") {
        for (const e of t)
          if (
            (Object.assign(e, this.p, {
              updated_at: nowIso(),
            }),
            this.t === "complaints" && this.p.priority)
          ) {
            const i = {
              merah: 2,
              kuning: 24,
              hijau: 168,
            }[this.p.priority];
            ((e.due_at = new Date(Date.now() + i * 36e5).toISOString()),
              (e.screened_by = DEMO_USER_ID),
              e.status === "baru" && (e.status = "disaring"));
          }
      }
      return (
        this.op === "delete" && (db[this.t] = n.filter((e) => !t.includes(e))),
        {
          data: null,
          error: null,
        }
      );
    } catch (n) {
      return {
        data: null,
        error: {
          message: n.message,
        },
      };
    }
  }
}

const rpcHandlers = {
  my_profile: () =>
    demoSession
      ? (({ user_id: a, full_name: n, email: t, roles: e }) => ({
          user_id: a,
          full_name: n,
          email: t,
          roles: e,
        }))(db.admin_users.find((a) => a.user_id === DEMO_USER_ID))
      : null,
  fund_position: ({ p_project: a, p_phase: n }) => [fundOf(a, n)],
  submit_transaction: ({ p_id: a }) => {
    const n = db.transactions.find(
      (t) => t.id === a && t.created_by === DEMO_USER_ID && t.status === "draf",
    );
    (n || fail("Rekod tidak dijumpai atau bukan draf anda."),
      Object.assign(n, {
        status: "menunggu",
        submitted_at: nowIso(),
      }));
  },
  review_transaction: ({ p_id: a, p_approve: n, p_note: t }) => {
    const e = db.transactions.find((i) => i.id === a);
    if (
      ((!e || e.status !== "menunggu") &&
        fail("Rekod tidak menunggu kelulusan."),
      e.created_by === DEMO_USER_ID &&
        fail(
          "Semakan berganda: anda tidak boleh meluluskan rekod yang anda sendiri masukkan.",
        ),
      !n && !t && fail("Nyatakan sebab penolakan."),
      n)
    ) {
      const i = fundOf(e.project_id, e.phase_id);
      (["komitmen", "perbelanjaan"].includes(e.txn_type) &&
        num(e.amount) > i.baki &&
        fail(
          `Amaun (RM${e.amount}) melebihi baki tersedia (RM${i.baki}). Dana projek/fasa lain tidak digunakan secara automatik.`,
        ),
        e.txn_type === "bayar_komitmen" &&
          num(e.amount) > i.komitmen &&
          fail("Amaun melebihi komitmen belum dibayar."));
    }
    Object.assign(e, {
      status: n ? "diluluskan" : "ditolak",
      reviewed_by: DEMO_USER_ID,
      reviewed_at: nowIso(),
      review_note: t || null,
    });
  },
  void_transaction: ({ p_id: a, p_reason: n }) => {
    const t = db.transactions.find(
      (e) => e.id === a && e.status === "diluluskan",
    );
    (t || fail("Hanya rekod diluluskan boleh dibatalkan."),
      Object.assign(t, {
        status: "dibatalkan",
        voided_by: DEMO_USER_ID,
        voided_at: nowIso(),
        void_reason: n,
      }));
  },
  set_document_public: ({ p_id: a, p_public: n }) => {
    const t = db.documents.find((e) => e.id === a);
    ((!t || (t.doc_type === "penyata_bank" && n)) &&
      fail("Penyata bank tidak boleh diterbitkan terus."),
      Object.assign(t, {
        is_public: n,
        published_at: n ? nowIso() : null,
      }));
  },
  submit_complaint: (a) => {
    const n = "ADN-" + Math.random().toString(36).slice(2, 8).toUpperCase(),
      t = Math.random().toString(36).slice(2, 12).toUpperCase(),
      e = uuid();
    return (
      db.complaints.push({
        id: e,
        ref_code: n,
        _token: t,
        category: a.p_category,
        description: a.p_description,
        location: a.p_location,
        incident_date: a.p_incident_date,
        urgent_flag: a.p_urgent,
        priority: null,
        status: "baru",
        created_at: nowIso(),
        updated_at: nowIso(),
      }),
      a.p_anonymous ||
        db.complaint_contacts.push({
          complaint_id: e,
          name: a.p_name,
          phone: a.p_phone,
          email: a.p_email,
          relationship: a.p_relationship,
        }),
      {
        ref: n,
        token: t,
      }
    );
  },
  complaint_status: ({ p_ref: a, p_token: n }) => {
    const t = db.complaints.find(
      (e) =>
        e.ref_code === a.trim().toUpperCase() &&
        (e._token === n.trim().toUpperCase() || !e._token),
    );
    return (
      t || fail("Rujukan atau kod semakan tidak sah."),
      {
        ref: t.ref_code,
        status: t.status,
        kemas_kini: t.public_update,
        diterima: t.created_at,
        dikemas_kini: t.updated_at,
      }
    );
  },
  submit_donation_notice: (a) => {
    const n = db.projects.find((e) => e.slug === a.p_project_slug),
      t = nextRef("SBG", 5);
    return (
      db.donation_notices.push({
        id: uuid(),
        notice_no: t,
        project_id: n.id,
        amount: a.p_amount,
        paid_date: a.p_paid_date,
        payment_ref: a.p_payment_ref,
        donor_name: a.p_name,
        donor_phone: a.p_phone,
        source_category: a.p_is_sponsor ? "tajaan" : "derma",
        status: "baru",
        created_at: nowIso(),
      }),
      {
        notice_no: t,
      }
    );
  },
  match_donation_notice: ({ p_id: a, p_phase: n, p_bank_ref: t }) => {
    const e = db.donation_notices.find(
      (o) => o.id === a && o.status === "baru",
    );
    e || fail("Notis telah diproses.");
    const i = uuid();
    return (
      db.transactions.push({
        id: i,
        ref_no: nextRef("TX", 6),
        project_id: e.project_id,
        phase_id: n,
        txn_type: "kutipan",
        source_category: e.source_category,
        amount: e.amount,
        txn_date: e.paid_date,
        public_note: "Sumbangan disahkan dengan penyata bank",
        bank_ref: t,
        internal_note: "Daripada notis " + e.notice_no,
        status: "menunggu",
        created_by: DEMO_USER_ID,
        created_at: nowIso(),
        submitted_at: nowIso(),
      }),
      Object.assign(e, {
        status: "dipadankan",
        transaction_id: i,
        phase_id: n,
      }),
      i
    );
  },
  place_order: (a) => {
    const n = nextRef("KDP", 4),
      t = Math.random().toString(36).slice(2, 10).toUpperCase(),
      e = a.p_items.map((l) => {
        const d = db.products.find((u) => u.id === l.product_id);
        return (
          d.stock < l.qty &&
            fail(`Stok ${d.name} tidak mencukupi (baki ${d.stock}).`),
          (d.stock -= l.qty),
          {
            id: refCounter++,
            product_id: d.id,
            name: d.name,
            unit_price: d.price,
            unit_cost: d.unit_cost,
            qty: l.qty,
          }
        );
      }),
      i = e.reduce((l, d) => l + d.unit_price * d.qty, 0),
      o = e.reduce((l, d) => l + d.unit_cost * d.qty, 0);
    return (
      db.orders.push({
        id: uuid(),
        order_no: n,
        _token: t,
        customer_name: a.p_name,
        customer_phone: a.p_phone,
        fulfilment: a.p_fulfilment,
        student_note: a.p_student_note,
        notes: a.p_notes,
        total: i,
        cost_total: o,
        status: "menunggu_bayaran",
        order_items: e,
        created_at: nowIso(),
      }),
      {
        order_no: n,
        token: t,
        total: i,
      }
    );
  },
  order_status: ({ p_order_no: a, p_token: n }) => {
    const t = db.orders.find(
      (e) =>
        e.order_no === a.trim().toUpperCase() &&
        (e._token === n.trim().toUpperCase() || !e._token),
    );
    return (
      t || fail("No. pesanan atau kod semakan tidak sah."),
      {
        order_no: t.order_no,
        status: t.status,
        total: t.total,
        items: t.order_items,
        dibuat: t.created_at,
      }
    );
  },
  submit_order_payment: ({ p_order_no: a, p_payment_ref: n }) => {
    const t = db.orders.find((e) => e.order_no === a.trim().toUpperCase());
    Object.assign(t, {
      payment_ref: n,
      status: "bayaran_dihantar",
    });
  },
  confirm_order_payment: ({ p_order: a, p_bank_ref: n }) => {
    const t = db.orders.find((o) => o.id === a),
      e = db.projects.find((o) => o.slug === "dana-kecemerlangan"),
      i = uuid();
    return (
      db.transactions.push({
        id: i,
        ref_no: nextRef("TX", 6),
        project_id: e.id,
        phase_id: null,
        txn_type: "kutipan",
        source_category: "jualan_produk",
        amount: t.total,
        txn_date: nowIso().slice(0, 10),
        public_note: "Jualan Kedai PIBG",
        bank_ref: n,
        internal_note: "Pesanan " + t.order_no,
        status: "menunggu",
        created_by: DEMO_USER_ID,
        created_at: nowIso(),
        submitted_at: nowIso(),
      }),
      Object.assign(t, {
        status: "dibayar",
        paid_at: nowIso(),
        transaction_id: i,
      }),
      i
    );
  },
  set_order_status: ({ p_order: a, p_status: n }) => {
    const t = db.orders.find((e) => e.id === a);
    if (n === "dibatalkan")
      for (const e of t.order_items)
        db.products.find((i) => i.id === e.product_id).stock += e.qty;
    t.status = n;
  },
  grant_admin: ({ p_email: a, p_full_name: n, p_roles: t }) => {
    const e = db.admin_users.find((i) => i.email === a.toLowerCase());
    e
      ? Object.assign(e, {
          full_name: n,
          roles: t,
          active: !0,
        })
      : db.admin_users.push({
          user_id: uuid(),
          full_name: n,
          email: a.toLowerCase(),
          roles: t,
          active: !0,
        });
  },
};

const authListeners = new Set();

const emitAuth = (a) => authListeners.forEach((n) => n(a, demoSession));

const sb = {
  from: (a) => new DemoQuery(a),
  rpc: async (a, n = {}) => {
    await new Promise((t) => setTimeout(t, 80));
    try {
      return rpcHandlers[a]
        ? {
            data: (await rpcHandlers[a](n)) ?? null,
            error: null,
          }
        : {
            data: null,
            error: null,
          };
    } catch (t) {
      return {
        data: null,
        error: {
          message: t.message,
        },
      };
    }
  },
  auth: {
    getSession: async () => ({
      data: {
        session: demoSession,
      },
    }),
    onAuthStateChange: (a) => (
      authListeners.add(a),
      {
        data: {
          subscription: {
            unsubscribe: () => authListeners.delete(a),
          },
        },
      }
    ),
    signInWithPassword: async ({ email: a }) => (
      (demoSession = {
        user: {
          id: DEMO_USER_ID,
          email: a,
        },
      }),
      emitAuth("SIGNED_IN"),
      {
        data: {
          session: demoSession,
        },
        error: null,
      }
    ),
    signOut: async () => (
      (demoSession = null),
      emitAuth("SIGNED_OUT"),
      {
        error: null,
      }
    ),
    resetPasswordForEmail: async () => ({
      error: null,
    }),
    updateUser: async () => ({
      data: {},
      error: null,
    }),
  },
  storage: {
    from: () => ({
      getPublicUrl: () => ({
        data: {
          publicUrl: "",
        },
      }),
      createSignedUrl: async () => ({
        data: {
          signedUrl:
            "data:text/plain;charset=utf-8," +
            encodeURIComponent(
              "Pratonton: fail sebenar disimpan dalam Supabase Storage.",
            ),
        },
        error: null,
      }),
      upload: async () => ({
        error: {
          message:
            "Muat naik fail tidak tersedia dalam pratonton (perlukan Supabase Storage).",
        },
      }),
      remove: async () => ({
        error: null,
      }),
    }),
  },
};

export {
  nowIso,
  uuid,
  num,
  refCounter,
  nextRef,
  fail,
  demoSession,
  isSignedIn,
  myRoles,
  iHaveRole,
  fundOf,
  publicProjects,
  demoViews,
  tableRows,
  DemoQuery,
  rpcHandlers,
  authListeners,
  emitAuth,
  sb,
};
