import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiService } from './api.service';
import { SessionService } from './session.service';
import { StorageService } from './storage.service';

describe('Web session isolation', () => {
  const login = (id: string) => ({
    status: true, data: { tenantId: 'school', name: 'Student ' + id, studentId: id, admissionNo: id, sessionToken: 'token-' + id },
  });
  let api: jasmine.SpyObj<ApiService>;
  let storage: jasmine.SpyObj<StorageService>;
  let session: SessionService;

  beforeEach(() => {
    api = jasmine.createSpyObj('api', ['clearMedia', 'revokeWebSession']);
    api.revokeWebSession.and.resolveTo(true);
    storage = jasmine.createSpyObj('storage', ['saveUser', 'getUser', 'clearUser']);
    storage.getUser.and.returnValue(null);
    TestBed.configureTestingModule({ providers: [
      provideRouter([]), { provide: ApiService, useValue: api }, { provide: StorageService, useValue: storage },
    ] });
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    session = TestBed.inject(SessionService);
  });

  for (const action of ['logout', 'expiry', 'replacement']) {
    it('clears the previous student context on ' + action, () => {
      session.setSession(login('first'));
      session.currentTestId = 'exam_first';
      session.selectedCategory = 'previous';
      session.isRetest = true;
      session.storedAssignmentData = { answers: ['A'] };
      api.clearMedia.calls.reset();
      if (action === 'logout') session.logout();
      else if (action === 'expiry') api.onSessionExpired!();
      else session.setSession(login('next'));
      expect(session.currentTestId).toBe('');
      expect(session.selectedCategory).toBe('');
      expect(session.storedAssignmentData).toBeNull();
      expect(session.isRetest).toBeFalse();
      expect(api.clearMedia).toHaveBeenCalled();
      expect(session.userData?.admissionNo).toBe(action === 'replacement' ? 'next' : undefined);
    });
  }

  it('does not enter the portal if session storage fails', () => {
    storage.saveUser.and.throwError('storage blocked');
    expect(() => session.setSession(login('first'))).toThrow();
    expect(session.isLoggedIn).toBeFalse();
  });

  it('rejects a login response without a web token', () => {
    const response = login('first');
    response.data.sessionToken = '';
    expect(() => session.setSession(response)).toThrow();
    expect(storage.saveUser).not.toHaveBeenCalled();
    expect(session.isLoggedIn).toBeFalse();
  });
});
