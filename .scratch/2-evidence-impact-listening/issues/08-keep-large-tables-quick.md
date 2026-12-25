# 08: Keep the page quick when figures show large tables

**What to build:** A programme manager who shows a large table is never left with a frozen page.

**Blocked by:** 02

**Status:** resolved

- [x] Any set of figures the page accepts is worked out in 5 seconds or less, or the page stays usable while it works.
- [x] The limit, its message and the README agree.
- [x] A test covers tables with few columns and many rows, which are the slowest.

## Comments

- From the code quality review of [Pull request 2](https://github.com/ivorywanglw/charity-toolkits/pull/2). Figures can hold 1,000 numbers of people, but 245 rows by 4 columns took 29 seconds. 200 rows took 7 seconds and 150 took 3. Lowering the limit to about 600 avoids most of it.
- Needed before a public release.
- The limit is now 500 numbers. In a cloud container with four timings running at once, ordinary tables of that size took about a second, also after the file was corrected twice. The slowest found took 3.7 to 4.9 seconds in repeated runs, after two corrections: 115 rows by 4 columns of numbers below 5, also merged in three ways. Each correction adds a version to compare, and a slower computer takes longer.
- The code quality reviewer found two slower cases. A column of zeros froze the page for 48 seconds, and two files of 480 rows with nothing in common took 14. They now take 0.04 and about 2 seconds, and both are in the speed test.
- In [Pull request 57](https://github.com/ivorywanglw/charity-toolkits/pull/57).
