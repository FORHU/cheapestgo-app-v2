export interface User {
    id:         string;
    /** Null for an account made by SHOPRO sign-in, which has no email address. */
    email:      string | null;
    firstName:  string;
    lastName:   string;
    avatar?:    string;
    role:       'user' | 'admin';
}

export type AuthStep =
    | 'email'
    | 'login'
    | 'register'
    | 'verify'
    | 'reset'
    | 'success';
