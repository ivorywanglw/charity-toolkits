# 13: Read a charity number whichever register is chosen

**What to build:** Someone can paste any UK charity number, in the short or the long form, and get that charity, without first choosing its register.

**Blocked by:** None

**Status:** resolved

- [x] An English, Scottish or Northern Irish number that cannot belong to the chosen register is looked up in its own.
- [x] A number that no register could hold is called wrong, and is not reported as missing from one of them.

## Comments

- Found by the functional review of [Pull request 19](https://github.com/ivorywanglw/charity-toolkits/pull/19). Six digits without SC fit Scotland as well as another register, so the chosen register decides. A number that fits only one register, such as 012345, goes to that one.
- Delivered in [Pull request 36](https://github.com/ivorywanglw/charity-toolkits/pull/36).
