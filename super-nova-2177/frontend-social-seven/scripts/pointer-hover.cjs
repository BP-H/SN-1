// Gate only the hover pseudo-class. A grouped keyboard/selected selector must
// still work after touch, including on tablets with a connected mouse.
module.exports = {
  postcssPlugin: "supernova-pointer-hover",
  OnceExit(root) {
    root.walkRules((rule) => {
      if (rule.selector.includes(":hover")) {
        rule.selector = rule.selector.replace(
          /(?<!\\):hover\b/g,
          ":hover:where(:not([data-touch] *, :disabled))",
        );
      }
    });
  },
};
