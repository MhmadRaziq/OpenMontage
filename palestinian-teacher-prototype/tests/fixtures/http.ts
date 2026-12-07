import { createGenerationServer } from "../../server/http.ts";
import { fixtureAdapter } from "./model.ts";
createGenerationServer(fixtureAdapter).listen(8791, "127.0.0.1");
