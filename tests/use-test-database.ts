import { testDatabaseUrl } from "./database";

process.env.DATABASE_URL = testDatabaseUrl();
process.env.DATABASE_URL_UNPOOLED = process.env.DATABASE_URL;
