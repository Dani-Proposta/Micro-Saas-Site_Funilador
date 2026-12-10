import { useTranslation } from "react-i18next";
import classes from "../styles/AssinaturaAteliezinho.module.css";

export function AssinaturaAteliezinho() {
    const {t} = useTranslation("shell");
    return (
        <footer className={classes.assinatura}>
            <img src={`${import.meta.env.BASE_URL}brand/ateliezinho-assinatura.svg`} alt="" width={48} height={35} loading="lazy" decoding="async"/>
            <span>{t("developedAt")} <strong>Ateliêzinho</strong></span>
        </footer>
    );
}
