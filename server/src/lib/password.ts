import bcrypt from 'bcryptjs';

/** bcrypt 비용 계수. 높을수록 무차별 대입에 강하지만 느려진다. */
const SALT_ROUNDS = 10;

/** 평문 비밀번호를 솔트가 포함된 bcrypt 해시로 바꾼다. DB에는 이 해시만 저장한다. */
export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

/** 입력한 비밀번호가 저장된 해시와 일치하는지 확인한다. */
export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
