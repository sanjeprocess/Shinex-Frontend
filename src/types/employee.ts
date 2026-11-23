export interface Employee {
  epfNo: string;
  empCode?: string;            // branch code shown beside the EPF number (e.g. 91)
  nicNo?: string;
  firstName: string;
  lastName?: string;
  dateOfBirth?: string;
  gender?: 'Male'|'Female'|string;
  address?: string;
  homeContact?: string;
  mobile?: string;
  email?: string;

  plantCode?: string;
  sectionCode?: string;
  businessCenter?: string;
  hiredDate?: string;
  hiredMonth?: string;
  statusActive?: boolean;

  basicSalary?: number;
  dayRate?: number;
  dayAllowance?: number;
  nightAllowance?: number;
  sundayPoyaExtra?: number;
  mealType?: string;
  mealValue?: number;
  statutoryHolidayEligible?: boolean;

  bankAccountNumber?: string;
  bankName?: string;
  branchName?: string;
  branchCode?: string;
  swift?: string;

  deathDonation?: boolean;
  photoUrl?: string;
}
