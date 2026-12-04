import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { dbSslOptions, dbWantsSsl } from "../services/dbSsl";

describe("dbSslOptions", () => {
  const env = { ...process.env };
  beforeEach(() => {
    delete process.env.DATABASE_SSL;
    delete process.env.DATABASE_SSL_VERIFY;
    delete process.env.DATABASE_SSL_CA;
  });
  afterEach(() => {
    process.env = { ...env };
  });

  it("sin SSL en la URL no pide TLS", () => {
    expect(dbWantsSsl("postgres://u:p@localhost:5432/db")).toBe(false);
    expect(dbSslOptions("postgres://u:p@localhost:5432/db")).toBe(false);
    expect(dbSslOptions(undefined)).toBe(false);
  });

  it("sslmode=require en un host desconocido mantiene el comportamiento actual", () => {
    const url = "postgres://u:p@db:5432/x?sslmode=require";
    expect(dbWantsSsl(url)).toBe(true);
    expect(dbSslOptions(url)).toEqual({ rejectUnauthorized: false });
  });

  it("Neon NO se valida por defecto (cada entorno puede usar otro host)", () => {
    const url = "postgres://u:p@ep-x.c-15.us-east-1.aws.neon.tech:5432/x?sslmode=require";
    expect(dbSslOptions(url)).toEqual({ rejectUnauthorized: false });
  });

  it("Neon con DATABASE_SSL_VERIFY=1 sí valida", () => {
    process.env.DATABASE_SSL_VERIFY = "1";
    const url = "postgres://u:p@ep-x.c-15.us-east-1.aws.neon.tech:5432/x?sslmode=require";
    expect(dbSslOptions(url)).toEqual({ rejectUnauthorized: true });
  });

  it("DATABASE_SSL_VERIFY=0 desactiva la validación (rollback)", () => {
    process.env.DATABASE_SSL_VERIFY = "0";
    const url = "postgres://u:p@ep-x.c-15.us-east-1.aws.neon.tech:5432/x?sslmode=require&x=1";
    expect(dbSslOptions(url)).toEqual({ rejectUnauthorized: false });
  });

  it("con DATABASE_SSL_VERIFY=1 valida la cadena", () => {
    process.env.DATABASE_SSL_VERIFY = "1";
    expect(dbSslOptions("postgres://u:p@db:5432/x?sslmode=require")).toEqual({
      rejectUnauthorized: true,
    });
  });

  it("normaliza el PEM con \\n literales", () => {
    process.env.DATABASE_SSL_VERIFY = "1";
    process.env.DATABASE_SSL_CA = "-----BEGIN CERT-----\\nabc\\n-----END CERT-----";
    expect(dbSslOptions("postgres://u:p@db:5432/x?sslmode=require")).toEqual({
      rejectUnauthorized: true,
      ca: "-----BEGIN CERT-----\nabc\n-----END CERT-----",
    });
  });

  it("sslmode=verify-full activa validación sin variable", () => {
    expect(dbSslOptions("postgres://u:p@db:5432/x?sslmode=verify-full")).toEqual({
      rejectUnauthorized: true,
    });
  });
});
