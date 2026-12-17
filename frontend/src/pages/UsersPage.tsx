import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiError } from "../api/client";
import type { Role, User } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Alert, FieldError, PageHeader, PageLoader } from "../components/ui";
import { formatDate } from "../lib/labels";

export default function UsersPage() {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["users"],
    queryFn: async () => (await api.get<User[]>("/admin/users")).data,
  });
  const [form, setForm] = useState({ full_name: "", email: "", password: "", role: "hr" as Role });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const create = useMutation({
    mutationFn: async () => (await api.post<User>("/admin/users", form)).data,
    onSuccess: (u) => {
      setForm({ full_name: "", email: "", password: "", role: "hr" });
      setFieldErrors({});
      setMsg({ kind: "success", text: `Created ${u.email}.` });
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: ApiError) => {
      setFieldErrors(e.fieldErrors);
      setMsg({ kind: "error", text: e.message });
    },
  });

  const toggle = useMutation({
    mutationFn: async (u: User) => (await api.patch<User>(`/admin/users/${u.id}`, { is_active: !u.is_active })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
    onError: (e: ApiError) => setMsg({ kind: "error", text: e.message }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    create.mutate();
  };

  return (
    <div>
      <PageHeader title="Users" subtitle="Admin only. Create HR accounts and deactivate people who no longer need access." />
      {msg && <div className="mb-4"><Alert kind={msg.kind}>{msg.text}</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={submit} className="card space-y-3 p-5" noValidate>
          <h2 className="text-lg font-semibold">Add user</h2>
          <div>
            <label className="label" htmlFor="u-name">Full name</label>
            <input id="u-name" className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            <FieldError message={fieldErrors.full_name} />
          </div>
          <div>
            <label className="label" htmlFor="u-email">Email</label>
            <input id="u-email" type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <FieldError message={fieldErrors.email} />
          </div>
          <div>
            <label className="label" htmlFor="u-pass">Temporary password</label>
            <input id="u-pass" type="password" autoComplete="new-password" className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <p className="mt-1 text-xs text-ink/55">At least 8 characters with a letter and a number.</p>
            <FieldError message={fieldErrors.password} />
          </div>
          <div>
            <label className="label" htmlFor="u-role">Role</label>
            <select id="u-role" className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="hr">HR</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <button className="btn-primary w-full" disabled={create.isPending}>Create user</button>
        </form>

        <div className="card overflow-hidden lg:col-span-2">
          {isLoading ? (
            <PageLoader />
          ) : error ? (
            <div className="p-4"><Alert>{(error as ApiError).message}</Alert></div>
          ) : (
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="border-b border-line text-left text-[13px] font-semibold text-ink/50">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">User</th>
                  <th className="px-5 py-3.5 font-semibold">Role</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Created</th>
                  <th className="px-5 py-3.5 font-semibold">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data?.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3.5 font-semibold">
                      <div className="font-medium">{u.full_name}</div>
                      <div className="text-xs text-ink/55">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 uppercase">{u.role}</td>
                    <td className="hidden px-4 py-3 text-ink/55 sm:table-cell">{formatDate(u.created_at)}</td>
                    <td className="px-5 py-3.5 font-semibold">
                      {u.id === me?.id ? (
                        <span className="text-xs text-ink/45">You</span>
                      ) : (
                        <button
                          className={`text-sm hover:underline ${u.is_active ? "text-brick-600" : "text-leaf-600"}`}
                          onClick={() => toggle.mutate(u)}
                        >
                          {u.is_active ? "Deactivate" : "Reactivate"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
