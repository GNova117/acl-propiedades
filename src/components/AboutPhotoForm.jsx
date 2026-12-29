import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ABOUT_PHOTO_KEY, aboutPhotoUrl } from "../lib/aboutPage";
import { db } from "../lib/dataStore";
import { confirmDialog, notify } from "../lib/toast";
import FileDrop from "./FileDrop";

// La foto de la página «Nosotros». Se guarda al elegirla (no hay nada más que llenar).
export default function AboutPhotoForm() {
  const { t } = useTranslation();
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve(db.getSiteSetting(ABOUT_PHOTO_KEY))
      .then((value) => active && setUrl(aboutPhotoUrl(value)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const save = async (file) => {
    setSaving(true);
    try {
      setUrl(await db.saveAboutPhoto(file));
      notify(t(file ? "aboutPhoto.saved" : "aboutPhoto.removed"));
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) save(file);
  };
  const remove = async () => {
    if (await confirmDialog(t("aboutPhoto.removeConfirm"))) save(null);
  };

  return (
    <section className="card admin-form site-settings" data-testid="about-photo">
      <fieldset className="site-settings__group" disabled={saving}>
        <legend>{t("aboutPhoto.title")}</legend>
        <p className="form-hint">{t("aboutPhoto.hint")}</p>
        {url && <img src={url} alt={t("aboutPhoto.current")} className="site-settings__photo" />}
        <div className="form-field">
          <label htmlFor="about-photo-file">{t("aboutPhoto.label")}</label>
          <FileDrop><input id="about-photo-file" type="file" accept="image/*" onChange={pick} /></FileDrop>
        </div>
        {url && <button type="button" className="btn btn-outline btn-sm" onClick={remove}>{t("aboutPhoto.remove")}</button>}
      </fieldset>
    </section>
  );
}
