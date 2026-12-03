const allowedStatuses = new Set([400,401,403,404,408,409,413,422,429,500,502,503,504]);
export function modelError(code,status){const error=new Error('Niepowodzenie komunikacji z modelem.');error.minionCode=code;if(allowedStatuses.has(status))error.httpStatus=status;return error;}
export function safeFailure(error,stage){
 let code=typeof error?.minionCode==='string'&&/^(LLM_[A-Z_0-9]+|GITHUB_HTTP_ERROR)$/.test(error.minionCode)?error.minionCode:undefined;
 if(!code&&stage==='model')code=['TimeoutError','AbortError'].includes(error?.name)?'LLM_TIMEOUT':'LLM_CONNECTION_ERROR';
 const status=allowedStatuses.has(error?.httpStatus)?error.httpStatus:undefined;
 let message;
 if(stage==='model'){
  if(status===429)message='Dostawca modelu odrzucił żądanie z powodu limitu. Sprawdź limity i rozliczenia API lub spróbuj później.';
  else if(status===401||status===403)message='Dostawca modelu odrzucił dostęp. Sprawdź klucz API i jego ograniczenia w konfiguracji backendu.';
  else if(status===404)message='Wybrany model nie jest dostępny. Sprawdź nazwę modelu i dostęp do niego dla klucza API.';
  else if(status===400||status===422)message='Dostawca modelu odrzucił format żądania lub konfigurację modelu.';
  else if(code==='LLM_TIMEOUT')message='Model nie odpowiedział w wyznaczonym czasie. Spróbuj ponownie później.';
  else if(code==='LLM_RESPONSE_TRUNCATED')message='Model przekroczył limit odpowiedzi i nie zwrócił pełnej decyzji.';
  else if(code==='LLM_RESPONSE_BLOCKED')message='Dostawca modelu zablokował odpowiedź lub nie zakończył analizy.';
  else if(code==='LLM_INVALID_DECISION'||code==='LLM_EMPTY_RESPONSE')message='Model nie zwrócił poprawnej decyzji JSON. Poprawka nie została wykonana.';
  else if(status>=500)message='Usługa modelu jest chwilowo niedostępna. Spróbuj ponownie później.';
  else message='Nie udało się połączyć z modelem. Sprawdź stan dostawcy i konfigurację backendu.';
 }else if(stage==='commit_push')message='Nie udało się zapisać lub wysłać gałęzi do GitHub. Sprawdź uprawnienia tokenu i gałąź przed ponowieniem.';
 else if(stage==='pull_request')message='Nie udało się potwierdzić utworzenia Pull Request. Sprawdź GitHub przed ponowieniem; gałąź mogła już zostać wysłana.';
 else message='Nie udało się przygotować środowiska lub odczytać kodu. Sprawdź raport i konfigurację agenta.';
 return {stage,code:code||'EXECUTION_ERROR',...(status?{httpStatus:status}:{}),message};
}
