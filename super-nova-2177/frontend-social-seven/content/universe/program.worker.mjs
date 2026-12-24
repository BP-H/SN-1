// The only evaluation in this worker is inside a separate QuickJS/Wasm heap.
// No host callbacks, module loader, DOM, sockets, timers or credentials.
import variant from "@jitl/quickjs-wasmfile-release-sync";
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";

const setup = `(() => {
  const commands = [], stringify = JSON.stringify;
  for (const op of ["clear","circle","rect","line","tri","text","photo"]) {
    globalThis[op] = (...args) => {
      if (commands.length < 600) commands.push([op,...args]);
    };
  }
  return input => {
    commands.length = 0;
    frame(input);
    return stringify(commands);
  };
})()`;
let context, tick, deadline;
function run(source) {
  const result = context.evalCode(source, "world.js", { type: "global" });
  if (result.error) {
    const error = result.error;
    let message = "Program stopped. Check the code or simplify the frame.";
    try {
      const detail = context.getProp(error, "message");
      if (context.typeof(detail) === "string") message = context.getString(detail).slice(0, 180);
      detail.dispose();
    } finally {
      error.dispose();
    }
    throw new Error(message);
  }
  return result.value;
}

self.onmessage = async ({ data }) => {
  try {
    if (typeof data.program === "string") {
      const engine = await newQuickJSWASMModuleFromVariant(variant);
      context = engine.newContext();
      context.runtime.setMemoryLimit(8 * 1024 * 1024);
      context.runtime.setMaxStackSize(192 * 1024);
      context.runtime.setInterruptHandler(() => performance.now() > deadline);
      deadline = performance.now() + 200;
      tick = run(setup);
      run(data.program).dispose();
      if (run('typeof frame === "function"').consume((h) => context.dump(h)) !== true) {
        throw new Error("Define a function named frame.");
      }
      self.postMessage({ ready: true });
      return;
    }
    deadline = performance.now() + 65;
    const input = run("(" + JSON.stringify(data.input) + ")");
    const result = context.callFunction(tick, context.undefined, input);
    input.dispose();
    if (result.error) {
      const message = context.getProp(result.error, "message");
      const detail = context.typeof(message) === "string" && context.getString(message).slice(0, 180);
      message.dispose();
      result.error.dispose();
      throw new Error(detail || "Frame failed to run.");
    }
    const json = context.getString(result.value);
    result.value.dispose();
    if (json.length > 96000) throw new Error("Too much drawing data in one frame.");
    self.postMessage({ commands: JSON.parse(json) });
  } catch (error) {
    self.postMessage({ error: (error.message || "World unavailable").slice(0, 180) });
    self.close();
  }
};
