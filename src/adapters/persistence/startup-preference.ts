const key = 'casemodel.bpwin.hideWelcome';

export function showWelcomeOnStartup(): boolean {
  try {
    return localStorage.getItem(key) !== '1';
  } catch {
    return true;
  }
}

export function setShowWelcomeOnStartup(show: boolean): boolean {
  try {
    localStorage.setItem(key, show ? '0' : '1');
    return true;
  } catch {
    return false;
  }
}
