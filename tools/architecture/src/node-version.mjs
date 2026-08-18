const EXPECTED_NODE_MAJOR = 24;

export function parseNodeMajor(version) {
  if (typeof version !== "string") {
    return null;
  }
  const match = /^v?(\d+)\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.exec(version);
  return match === null ? null : Number.parseInt(match[1], 10);
}

export function checkNodeVersion(version, expectedMajor = EXPECTED_NODE_MAJOR) {
  const major = parseNodeMajor(version);
  if (major === null) {
    return {
      ok: false,
      diagnostic: `Lodya requires a semantic Node.js version; received "${String(version)}".`,
    };
  }
  if (major !== expectedMajor) {
    return {
      ok: false,
      diagnostic: `Lodya requires Node.js major ${expectedMajor}; received ${version}.`,
    };
  }
  return { ok: true, diagnostic: null };
}
