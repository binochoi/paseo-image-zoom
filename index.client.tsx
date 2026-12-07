import type { PluginClientContext } from "@getpaseo/plugin/client";
import { startZoom } from "./client/web";

export default function contribute(_client: PluginClientContext) {
  return startZoom();
}
