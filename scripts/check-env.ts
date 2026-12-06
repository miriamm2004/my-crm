// Diagnóstico: muestra si .env.local se lee bien SIN enseñar la clave.
import "./env";
const url = process.env.SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
console.log("URL:", JSON.stringify(url));
console.log("Key empieza por:", JSON.stringify(key.slice(0, 6)), "| longitud:", key.length);
console.log("Espacios o comillas en la clave:", /[\s"']/.test(key));
console.log("Variables leídas:", Object.keys(process.env).filter((k) => k.includes("SUPABASE")).map((k) => JSON.stringify(k)).join(", "));
