import { useState } from 'react';
import { Building2, ChevronRight } from 'lucide-react';

interface Company {
  id: string;
  name: string;
  slug: string;
  owner_name: string;
}

interface CustomerCompany {
  id: string;
  company_id: string;
  points: number;
  companies: Company;
}

interface CompanySelectorProps {
  customerCompanies: CustomerCompany[];
  onCompanySelect: (companyData: CustomerCompany) => void;
  customerName: string;
}

export default function CompanySelector({ customerCompanies, onCompanySelect, customerName }: CompanySelectorProps) {
  const [selectedCompany, setSelectedCompany] = useState<string>('');

  const handleSelect = () => {
    const selected = customerCompanies.find(cc => cc.company_id === selectedCompany);
    if (selected) {
      onCompanySelect(selected);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
            <Building2 className="w-8 h-8 text-white" />
          </div>
          <h2 className="mt-6 text-3xl font-bold text-gray-900">Selecionar Empresa</h2>
          <p className="mt-2 text-sm text-gray-600">
            Olá, <span className="font-medium">{customerName}</span>! Você tem acesso a múltiplas empresas.
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6 space-y-4">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Escolha uma empresa para acessar:</h3>
          
          <div className="space-y-3">
            {customerCompanies.map((cc) => (
              <div
                key={cc.id}
                className={`p-4 border rounded-lg cursor-pointer transition-all ${
                  selectedCompany === cc.company_id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                }`}
                onClick={() => setSelectedCompany(cc.company_id)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium text-gray-900">{cc.companies.name}</h4>
                    <p className="text-sm text-gray-600">Proprietário: {cc.companies.owner_name}</p>
                    <p className="text-sm text-blue-600 font-medium">{cc.points} pontos disponíveis</p>
                  </div>
                  <div className={`w-4 h-4 rounded-full border-2 ${
                    selectedCompany === cc.company_id
                      ? 'border-blue-500 bg-blue-500'
                      : 'border-gray-300'
                  }`}>
                    {selectedCompany === cc.company_id && (
                      <div className="w-full h-full rounded-full bg-white scale-50"></div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={handleSelect}
            disabled={!selectedCompany}
            className={`w-full flex items-center justify-center px-4 py-3 rounded-lg font-medium transition-colors ${
              selectedCompany
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-gray-300 text-gray-500 cursor-not-allowed'
            }`}
          >
            Continuar
            <ChevronRight className="w-4 h-4 ml-2" />
          </button>
        </div>
      </div>
    </div>
  );
}
