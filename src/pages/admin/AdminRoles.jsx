import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { db } from "../../lib/dataStore";
import { SECTION_KEYS, ADMIN_ROLE_SLUG } from "../../lib/accessControl";
import "./admin.css";
import { menuFor } from "../../lib/adminNav";
import "./AdminLogin.css";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError } from "../../lib/loadError";
import { deletePrompt } from "../../lib/deletePrompt";
import { selectableAdvisors } from "../../lib/selectableAdvisors";

export default function AdminRoles() {
  const { t, i18n } = useTranslation();
  const [roles, setRoles] = useState([]);
  const [access, setAccess] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [lastSignIns, setLastSignIns] = useState({}); // 1166: por correo en minúsculas
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleSections, setNewRoleSections] = useState([]);
  const [newRoleReadOnly, setNewRoleReadOnly] = useState(false);
  const [addingRole, setAddingRole] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState(null);
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editSections, setEditSections] = useState([]);
  const [editReadOnly, setEditReadOnly] = useState(false);
  const [savingRole, setSavingRole] = useState(false);
  const [newAccessEmail, setNewAccessEmail] = useState("");
  const [newAccessRoleId, setNewAccessRoleId] = useState("");
  const [newAccessAdvisorId, setNewAccessAdvisorId] = useState("");
  const [addingAccess, setAddingAccess] = useState(false);
  const [sendInvite, setSendInvite] = useState(true);
  const [inviteMessage, setInviteMessage] = useState("");
  const [invitingId, setInvitingId] = useState(null);
  const [deletingAccessId, setDeletingAccessId] = useState(null);
  const [changingAccessId, setChangingAccessId] = useState(null);

  const load = () => {
    Promise.all([db.getRoles(), db.getAccess(), db.getAdvisors()]).then(([roleData, accessData, advisorData]) => {
      setRoles(roleData);
      setAccess(accessData);
      setAdvisors(advisorData);
    }).catch(notifyLoadError);
  };

  useEffect(load, []);
  useEffect(() => {
    db.getLastSignIns()
      .then((rows) => setLastSignIns(Object.fromEntries(rows.map((r) => [String(r.email).toLowerCase(), r.last_sign_in_at]))))
      .catch(() => {});
  }, []);

  const toggleNewRoleSection = (key) => {
    setNewRoleSections((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleAddRole = async (e) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    setAddingRole(true);
    try {
      await db.addRole({ name: newRoleName, sections: newRoleSections, read_only: newRoleReadOnly });
      setNewRoleName("");
      setNewRoleSections([]);
      setNewRoleReadOnly(false);
      load();
    } catch (err) {
      notify(err.message || "Error al crear el rol");
    } finally {
      setAddingRole(false);
    }
  };

  // Copia los permisos en el formulario de rol nuevo, para partir de ahí.
  const duplicateRole = (role) => {
    setNewRoleName(t("accessControl.copyOf", { name: role.name }));
    setNewRoleSections([...(role.sections || [])]);
    setNewRoleReadOnly(Boolean(role.read_only));
    document.getElementById("role-new-name")?.focus();
  };

  const startEditRole = (role) => {
    setEditingRoleId(role.id);
    setEditName(role.name);
    setEditSections(role.sections || []);
    setEditReadOnly(Boolean(role.read_only));
  };

  const toggleEditSection = (key) => {
    setEditSections((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setSavingRole(true);
    try {
      await db.updateRole(editingRoleId, { name: editName, sections: editSections, read_only: editReadOnly });
      setEditingRoleId(null);
      load();
    } catch (err) {
      notify(err.message || "Error al guardar el rol");
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRole = async (role) => {
    if (!await confirmDialog(deletePrompt(t, role.name))) return;
    setDeletingRoleId(role.id);
    try {
      await db.deleteRole(role.id);
      load();
    } catch (err) {
      notify(err.message || t("accessControl.roleInUse"));
    } finally {
      setDeletingRoleId(null);
    }
  };

  // Invitación por correo (Edge Function invitar-usuario). Nunca lanza: deja un mensaje para quien la manda.
  const invite = async (email) => {
    setInviteMessage("");
    try {
      const { alreadyHasAccount } = await db.inviteUser(email);
      setInviteMessage(t(alreadyHasAccount ? "accessControl.inviteExists" : "accessControl.inviteSent", { email }));
    } catch (err) {
      const reason = /^invite:(\w+)$/.exec(String(err?.message || ""))?.[1];
      setInviteMessage(t(`accessControl.inviteErrors.${reason}`, { defaultValue: t("accessControl.inviteErrors.failed") }));
    }
  };

  const handleAddAccess = async (e) => {
    e.preventDefault();
    if (!newAccessEmail.trim() || !newAccessRoleId) return;
    setAddingAccess(true);
    try {
      const addedEmail = newAccessEmail;
      await db.addAccess({ email: newAccessEmail, role_id: newAccessRoleId, advisor_id: newAccessAdvisorId || null });
      // El acceso ya quedó dado; mandar la invitación es un paso aparte que puede fallar sin deshacerlo.
      if (sendInvite) await invite(addedEmail);
      setNewAccessEmail("");
      setNewAccessRoleId("");
      setNewAccessAdvisorId("");
      load();
    } catch (err) {
      notify(err.message || "Error al dar acceso");
    } finally {
      setAddingAccess(false);
    }
  };

  const handleChangeAccessRole = async (accessRow, roleId) => {
    const roleName = roles.find((r) => r.id === roleId)?.name || "";
    if (!await confirmDialog(t("accessControl.confirmRole", { email: accessRow.email, role: roleName }))) return;
    setChangingAccessId(accessRow.id);
    try {
      await db.updateAccess(accessRow.id, { role_id: roleId });
      load();
    } catch (err) {
      notify(err.message || "Error al cambiar el rol");
    } finally {
      setChangingAccessId(null);
    }
  };

  // 1059: el nombre con el que firma inspecciones quien no es asesor.
  const handleChangeAccessName = async (accessRow, name) => {
    if ((accessRow.display_name || "") === name) return;
    try {
      await db.updateAccess(accessRow.id, { display_name: name });
      load();
    } catch (err) {
      notify(err.message || t("common.saveError"));
    }
  };

  const handleChangeAccessAdvisor = async (accessRow, advisorId) => {
    setChangingAccessId(accessRow.id);
    try {
      await db.updateAccess(accessRow.id, { advisor_id: advisorId || null });
      load();
    } catch (err) {
      notify(err.message || "Error al vincular el asesor");
    } finally {
      setChangingAccessId(null);
    }
  };

  const handleDeleteAccess = async (accessRow) => {
    const roleName = roles.find((r) => r.id === accessRow.role_id)?.name || "";
    if (!await confirmDialog(t("accessControl.confirmRemove", { email: accessRow.email, role: roleName }))) return;
    setDeletingAccessId(accessRow.id);
    try {
      await db.deleteAccess(accessRow.id);
      load();
    } catch (err) {
      notify(err.message || t("common.deleteError"));
    } finally {
      setDeletingAccessId(null);
    }
  };

  const inUseCount = (roleId) => access.filter((a) => a.role_id === roleId).length;

  return (
    <div>
      <div className="admin-header">
        <h1>{t("accessControl.rolesTitle")}</h1>
      </div>

      <p className="form-hint">
        {t("backup.movedHint")} <Link to="/admin/respaldo">{t("backup.navTitle")}</Link>
      </p>

      <form className="card admin-form" onSubmit={handleAddRole} style={{ maxWidth: 560, marginBottom: "1.5rem" }}>
        <h2 className="profiling-section-title">{t("accessControl.newRole")}</h2>
        <div className="form-field">
          <label htmlFor="role-new-name">{t("accessControl.roleName")}</label>
          <input id="role-new-name" value={newRoleName} onChange={(e) => setNewRoleName(e.target.value)} placeholder="Ventas" />
        </div>
        <label className="access-control__checkbox">
          <input type="checkbox" checked={newRoleReadOnly} onChange={(e) => setNewRoleReadOnly(e.target.checked)} />
          {t("accessControl.readOnlyLabel")}
        </label>
        <p className="form-hint">{t("accessControl.readOnlyHint")}</p>
        <div className="form-field">
          <label>{t("accessControl.roleSections")}</label>
          <div className="access-control__checkbox-grid">
            {SECTION_KEYS.map((key) => (
              <label key={key} className="access-control__checkbox">
                <input type="checkbox" checked={newRoleSections.includes(key)} onChange={() => toggleNewRoleSection(key)} />
                {t(`accessControl.sections.${key}`)}
              </label>
            ))}
          </div>
        </div>
        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={addingRole || !newRoleName.trim()}>
            {addingRole ? <span className="spinner" /> : null}
            {t("accessControl.addRole")}
          </button>
        </div>
      </form>

      <div className="admin-zones-grid">
        {roles.map((role) => {
          const locked = role.slug === ADMIN_ROLE_SLUG;
          const inUse = inUseCount(role.id);
          if (editingRoleId === role.id) {
            return (
              <form key={role.id} className="card admin-zone-card admin-form" style={{ gridColumn: "1 / -1" }} onSubmit={handleSaveRole}>
                <div className="form-field">
                  <label htmlFor={`role-edit-name-${role.id}`}>{t("accessControl.roleName")}</label>
                  <input id={`role-edit-name-${role.id}`} value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                </div>
                <div className="form-field">
                  <label className="access-control__checkbox">
                    <input type="checkbox" checked={editReadOnly} onChange={(e) => setEditReadOnly(e.target.checked)} />
                    {t("accessControl.readOnlyLabel")}
                  </label>
                  <p className="form-hint">{t("accessControl.readOnlyHint")}</p>
                </div>
                <div className="form-field">
                  <label>{t("accessControl.roleSections")}</label>
                  <div className="access-control__checkbox-grid">
                    {SECTION_KEYS.map((key) => (
                      <label key={key} className="access-control__checkbox">
                        <input type="checkbox" checked={editSections.includes(key)} onChange={() => toggleEditSection(key)} />
                        {t(`accessControl.sections.${key}`)}
                      </label>
                    ))}
                  </div>
                </div>
                {inUse > 0 && <p className="form-hint">{t("accessControl.editAffects", { count: inUse })}</p>}
                <div className="admin-form__actions">
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingRole || !editName.trim()}>
                    {savingRole ? <span className="spinner" /> : null}
                    {t("common.save")}
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditingRoleId(null)} disabled={savingRole}>
                    {t("common.cancel")}
                  </button>
                </div>
              </form>
            );
          }
          return (
            <div key={role.id} className="card admin-zone-card">
              <h3>
                {role.name}
                {role.read_only && <span className="badge badge-sold" style={{ marginLeft: "0.5rem" }}>{t("accessControl.readOnlyBadge")}</span>}
              </h3>
              <p className="form-hint">
                {role.sections.length > 0 ? role.sections.map((key) => t(`accessControl.sections.${key}`)).join(", ") : "—"}
              </p>
              <details className="role-preview">
                <summary>{t("accessControl.preview")}</summary>
                <ul>
                  {menuFor(role.sections).map((item) => (
                    <li key={item.to}>{t(item.labelKey)}</li>
                  ))}
                </ul>
                {role.read_only && <p className="form-hint">{t("accessControl.readOnlyHint")}</p>}
              </details>
              {locked ? (
                <p className="form-hint">{t("accessControl.adminRoleLocked")}</p>
              ) : (
                <div className="admin-zone-card__row">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => startEditRole(role)}>
                    {t("common.edit")}
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => duplicateRole(role)}>
                    {t("accessControl.duplicate")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeleteRole(role)}
                    disabled={inUse > 0 || deletingRoleId === role.id}
                    title={inUse > 0 ? t("accessControl.roleInUse") : undefined}
                  >
                    {t("common.delete")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {roles.length === 0 && <p className="form-hint">{t("accessControl.noRoles")}</p>}
      </div>

      <div className="admin-header mt-10">
        <h2 className="admin-header__section">{t("accessControl.accessesTitle")}</h2>
      </div>

      <form className="card admin-form" onSubmit={handleAddAccess} style={{ maxWidth: 560, marginBottom: "1.5rem" }}>
        <h2 className="profiling-section-title">{t("accessControl.newAccess")}</h2>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="access-new-email">{t("accessControl.accessEmail")}</label>
            <input
              id="access-new-email"
              type="email"
              value={newAccessEmail}
              onChange={(e) => setNewAccessEmail(e.target.value)}
              placeholder="correo@aclpropiedades.com"
            />
          </div>
          <div className="form-field">
            <label htmlFor="access-new-role">{t("accessControl.accessRole")}</label>
            <select id="access-new-role" value={newAccessRoleId} onChange={(e) => setNewAccessRoleId(e.target.value)}>
              <option value="">—</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="access-new-advisor">{t("accessControl.accessAdvisor")}</label>
            <select id="access-new-advisor" value={newAccessAdvisorId} onChange={(e) => setNewAccessAdvisorId(e.target.value)}>
              <option value="">{t("accessControl.accessAdvisorNone")}</option>
              {selectableAdvisors(advisors).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <span className="form-hint">{t("accessControl.accessAdvisorHint")}</span>
          </div>
        </div>
        <label className="admin-login__show">
          <input type="checkbox" checked={sendInvite} onChange={(e) => setSendInvite(e.target.checked)} /> {t("accessControl.sendInvite")}
        </label>
        <p className="form-hint">{t("accessControl.sendInviteHint")}</p>
        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={addingAccess || !newAccessEmail.trim() || !newAccessRoleId}>
            {addingAccess ? <span className="spinner" /> : null}
            {t("accessControl.addAccess")}
          </button>
        </div>
      </form>

      {inviteMessage && (
        <p className="card" role="status" style={{ padding: "0.75rem 1rem", marginBottom: "1rem" }}>
          {inviteMessage}
        </p>
      )}

      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("accessControl.accessEmail")}</th>
              <th>{t("accessControl.accessRole")}</th>
              <th>{t("accessControl.accessAdvisor")}</th>
              {Object.keys(lastSignIns).length > 0 && <th>{t("accessControl.lastSignIn")}</th>}
              <th><span className="visually-hidden-cell">{t("common.actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {access.map((row) => (
              <tr key={row.id}>
                <td>
                  {row.email}
                  <input className="field-control field-control--sm d-block" aria-label={t("accessControl.displayNameOf", { email: row.email })} placeholder={t("accessControl.displayName")} defaultValue={row.display_name || ""} onBlur={(e) => handleChangeAccessName(row, e.target.value.trim())} />
                </td>
                <td>
                  <select className="field-control field-control--sm" aria-label={`${t("accessControl.accessRole")}: ${row.email}`} value={row.role_id} onChange={(e) => handleChangeAccessRole(row, e.target.value)} disabled={changingAccessId === row.id}>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <select
                    className="field-control field-control--sm"
                    aria-label={`${t("accessControl.accessAdvisor")}: ${row.email}`}
                    value={row.advisor_id || ""}
                    onChange={(e) => handleChangeAccessAdvisor(row, e.target.value)}
                    disabled={changingAccessId === row.id}
                  >
                    <option value="">{t("accessControl.accessAdvisorNone")}</option>
                    {selectableAdvisors(advisors, row.advisor_id).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </td>
                {Object.keys(lastSignIns).length > 0 && (
                  <td>
                    {lastSignIns[row.email?.toLowerCase()] ? new Date(lastSignIns[row.email.toLowerCase()]).toLocaleString(i18n.language) : t("accessControl.neverSignedIn")}
                  </td>
                )}
                <td className="admin-table__actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={invitingId === row.id}
                    onClick={async () => {
                      setInvitingId(row.id);
                      await invite(row.email);
                      setInvitingId(null);
                    }}
                  >
                    {t("accessControl.resendInvite")}
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteAccess(row)} disabled={deletingAccessId === row.id}>
                    {t("accessControl.removeAccess")}
                  </button>
                </td>
              </tr>
            ))}
            {access.length === 0 && (
              <tr>
                <td colSpan={4}>{t("accessControl.noAccess")}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
