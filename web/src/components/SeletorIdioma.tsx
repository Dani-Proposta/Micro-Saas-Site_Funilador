import { Button, NativeSelect, Stack } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { useControleIdioma } from "../i18n/contextoIdioma";

export function SeletorIdioma({disabled = false}: {disabled?: boolean} = {}) {
    const controle = useControleIdioma();
    const {t, i18n} = useTranslation("common");
    const idiomaAtual = i18n.resolvedLanguage === "en" ? "en" : "pt-BR";
    return <Stack gap="xs"><NativeSelect disabled={disabled || controle.ocupado} error={controle.erro ? t("languageSaveError") : undefined} size="sm" label={t("language")} value={idiomaAtual}
        data={[{value:"pt-BR",label:"Português (Brasil)"},{value:"en",label:"English"}]}
        onChange={event => {const idioma = event.currentTarget.value; if (idioma === "pt-BR" || idioma === "en") void controle.selecionar(idioma);}}/>
        {controle.erro && <Button size="xs" variant="subtle" disabled={disabled || controle.ocupado} onClick={() => void controle.selecionar(idiomaAtual)}>{t("languageSaveCurrent")}</Button>}</Stack>;
}
