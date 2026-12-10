import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString){
    throw new Error("faltou coisa no .env, a string do url n ta la provavelmente");
}

export const pool = new Pool({
    connectionString,
});
// Uma desconexão de cliente ocioso não deve encerrar o processo Node por evento error sem listener.
pool.on("error", (erro) => {
    console.error("PostgreSQL: conexão ociosa interrompida", erro.message);
});
