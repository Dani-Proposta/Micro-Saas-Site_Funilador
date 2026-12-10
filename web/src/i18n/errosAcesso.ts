// Adaptador temporário: preserva os contratos HTTP até a fase de códigos de erro.
const traducoes = new Map<string, string>([
    ["Idioma inválido", "Invalid language."],
    ["Não foi possível validar o convite", "Could not validate the invitation."],
    ["Convite não encontrado", "Invitation not found."],
    ["Este convite está utilizado", "This invitation has already been used."],
    ["Este convite está revogado", "This invitation has been revoked."],
    ["Este convite está expirado", "This invitation has expired."],
    ["Este cliente já possui acesso", "This client already has access."],
    ["Informe um nome válido", "Enter a valid name."],
    ["Informe um e-mail válido", "Enter a valid email address."],
    ["A senha deve possuir entre 8 e 128 caracteres", "Password must be between 8 and 128 characters."],
    ["Cliente não encontrado", "Client not found."],
    ["Este e-mail já está associado a uma conta", "This email is already associated with an account."],
    ["Já existe um cadastro conflitante", "A conflicting account already exists."],
    ["Convite indisponível", "Invitation unavailable."],
    ["Não foi possível validar o convite", "Could not validate the invitation."],
    ["Não foi possível concluir o cadastro", "Could not complete registration."],
    ["Código ou senha inválidos", "Invalid code or password."],
    ["Link inválido, expirado ou já utilizado. Solicite outro ao administrador", "Invalid, expired, or already used link. Request another from the administrator."],
    ["Escolha uma senha diferente da provisória", "Choose a password different from your temporary password."],
    ["A nova senha deve possuir de 8 a 128 caracteres", "Your new password must be between 8 and 128 characters."],
    ["Sessão indisponível. Entre novamente", "Session unavailable. Sign in again."],
    ["Senha provisória expirada. Solicite uma nova recuperação", "Temporary password expired. Request a new recovery."],
    ["Não há troca de senha provisória disponível", "No temporary password change is available."],
    ["Sessão de recuperação indisponível. Entre novamente com a senha provisória ou solicite outra recuperação", "Recovery session unavailable. Sign in again with the temporary password or request a new recovery."],
    ["Não foi possível redefinir a senha", "Could not reset your password."],
    ["Falha ao redefinir a senha", "Could not reset your password."],
    ["Falha ao concluir cadastro", "Could not complete registration."],
]);

export function traduzirErroAcesso(mensagem: string, idioma: string): string {
    if (idioma !== "en") return mensagem;
    return traducoes.get(mensagem.trim().replace(/\.$/, "")) ?? mensagem;
}
