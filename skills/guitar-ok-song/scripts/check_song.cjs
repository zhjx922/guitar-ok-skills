#!/usr/bin/env node
// Preserve the original command name and multi-file exit status.
const {check} = require('./ok.cjs')
try { check(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exitCode = 2 }
