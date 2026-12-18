import { uid, duplicateKey } from '../core/model.ts';
import type { AppState, Deck, Vocabulary } from '../core/model.ts';
import { newSchedule } from '../core/scheduler.ts';

type Entry = [string,string,string,string?];
const content: {deck:Deck; entries:Entry[]}[] = [
  {deck:{id:'ielts-education',name:'Education',goal:'IELTS',description:'Học tập, cơ hội và kỹ năng.'},entries:[
    ['access to education','khả năng tiếp cận giáo dục','Access to education should not depend on family income.'],
    ['lifelong learning','việc học suốt đời','Lifelong learning helps adults adapt to new technology.'],
    ['critical thinking','tư duy phản biện','Students develop critical thinking by comparing different arguments.'],
    ['tuition fees','học phí','High tuition fees can discourage students from applying.'],
    ['academic performance','kết quả học tập','Sleep can affect a student’s academic performance.'],
    ['practical skills','kỹ năng thực hành','This course combines theory with practical skills.'],
    ['compulsory','bắt buộc','School attendance is compulsory for children of this age.','adjective'],
    ['curriculum','chương trình giảng dạy','The school has added coding to its curriculum.','noun'],
    ['scholarship','học bổng','She received a scholarship to study engineering.','noun'],
    ['distance learning','học từ xa','Distance learning gives students more flexibility.']
  ]},
  {deck:{id:'ielts-environment',name:'Environment',goal:'IELTS',description:'Môi trường, tài nguyên và phát triển.'},entries:[
    ['reduce emissions','giảm lượng khí thải','Better public transport can help reduce emissions.'],
    ['renewable energy','năng lượng tái tạo','The city is investing in renewable energy.'],
    ['natural resources','tài nguyên thiên nhiên','We need to use natural resources more carefully.'],
    ['sustainable development','phát triển bền vững','Sustainable development considers both people and the environment.'],
    ['biodiversity','đa dạng sinh học','Protecting forests helps preserve biodiversity.','noun'],
    ['carbon footprint','lượng phát thải carbon gắn với một hoạt động hoặc cá nhân','Taking the train can reduce your carbon footprint.'],
    ['single-use plastic','nhựa dùng một lần','The café no longer uses single-use plastic.'],
    ['conservation','sự bảo tồn','Local volunteers support wildlife conservation.','noun'],
    ['drought','hạn hán','A prolonged drought has damaged the crops.','noun'],
    ['raise awareness','nâng cao nhận thức','School projects can raise awareness of air pollution.']
  ]},
  {deck:{id:'ielts-health',name:'Health',goal:'IELTS',description:'Sức khỏe, lối sống và cộng đồng.'},entries:[
    ['balanced diet','chế độ ăn cân bằng','A balanced diet includes a variety of foods.'],
    ['sedentary lifestyle','lối sống ít vận động','A sedentary lifestyle may increase health risks.'],
    ['mental well-being','trạng thái tinh thần khỏe mạnh','Regular breaks can support mental well-being.'],
    ['preventive care','chăm sóc phòng ngừa bệnh','The clinic provides preventive care for local families.'],
    ['life expectancy','tuổi thọ kỳ vọng','Life expectancy varies between regions.'],
    ['public health','y tế công cộng','Clean drinking water is a public health priority.'],
    ['physical activity','hoạt động thể chất','Walking is an accessible form of physical activity.'],
    ['chronic','mạn tính, kéo dài','The programme supports people with chronic illnesses.','adjective'],
    ['accessible','dễ tiếp cận, có thể sử dụng','Healthcare should be accessible to rural communities.','adjective'],
    ['cope with stress','đối phó với căng thẳng','Exercise can help people cope with stress.']
  ]},
  {deck:{id:'toeic-office',name:'Office & Meetings',goal:'TOEIC',description:'Email, lịch họp và công việc văn phòng.'},entries:[
    ['reschedule','đổi lịch','We need to reschedule the meeting.','verb'],
    ['agenda','chương trình cuộc họp','Please review the agenda before Monday.','noun'],
    ['minutes','biên bản cuộc họp','The assistant emailed the minutes after the meeting.','plural noun'],
    ['deadline','hạn chót','The deadline for the report is Friday.','noun'],
    ['attachment','tệp đính kèm','You will find the invoice in the attachment.','noun'],
    ['confirm','xác nhận','Please confirm your attendance by tomorrow.','verb'],
    ['quarterly','hằng quý','The team reviews its quarterly sales results.','adjective'],
    ['in advance','trước, từ trước','Please book the meeting room in advance.'],
    ['follow up','theo dõi hoặc liên hệ tiếp','I will follow up with the client tomorrow.'],
    ['be in charge of','phụ trách','You will be in charge of the new project.']
  ]},
  {deck:{id:'toeic-travel',name:'Travel',goal:'TOEIC',description:'Chuyến công tác, đặt chỗ và di chuyển.'},entries:[
    ['itinerary','lịch trình chuyến đi','The travel agent sent us a detailed itinerary.','noun'],
    ['boarding pass','thẻ lên máy bay','Please show your boarding pass at the gate.'],
    ['accommodation','chỗ ở','The company will arrange accommodation near the office.','noun'],
    ['departure','sự khởi hành','Our departure has been delayed by an hour.','noun'],
    ['reservation','việc đặt chỗ','I would like to change my reservation.','noun'],
    ['reimbursement','việc hoàn trả khoản tiền đã chi','Please keep your receipts for reimbursement.','noun'],
    ['complimentary','được cung cấp miễn phí','The hotel offers a complimentary breakfast.','adjective'],
    ['shuttle service','dịch vụ xe đưa đón','A shuttle service connects the hotel and the airport.'],
    ['round trip','chuyến đi khứ hồi','The price includes a round trip to the conference.'],
    ['check in','làm thủ tục nhận phòng hoặc lên chuyến bay','You can check in online before your flight.']
  ]},
  {deck:{id:'toeic-recruitment',name:'Recruitment',goal:'TOEIC',description:'Tuyển dụng, ứng tuyển và đào tạo.'},entries:[
    ['submit an application','nộp đơn ứng tuyển','Please submit an application through our website.'],
    ['vacancy','vị trí việc làm còn trống','There is a vacancy in the marketing department.','noun'],
    ['candidate','ứng viên','Each candidate will have a short interview.','noun'],
    ['qualifications','bằng cấp hoặc trình độ chuyên môn','The advertisement lists the required qualifications.','plural noun'],
    ['relevant experience','kinh nghiệm liên quan','Applicants should have relevant experience in sales.'],
    ['reference','người cung cấp nhận xét về ứng viên','Please provide the name of one professional reference.','noun'],
    ['probation period','thời gian thử việc','New employees complete a three-month probation period.'],
    ['annual leave','nghỉ phép hằng năm','Employees can request annual leave through the portal.'],
    ['orientation','buổi hướng dẫn cho người mới','The orientation starts at nine on Monday.','noun'],
    ['eligible','đủ điều kiện','Full-time employees are eligible for this benefit.','adjective']
  ]}
];
export const starterDecks=content;
export function starterVocabulary(deckId:string, now=new Date()):Vocabulary[] {
  const set=content.find(s=>s.deck.id===deckId);
  if (!set) throw new Error('Không tìm thấy bộ mẫu.');
  return set.entries.map(([term,meaning,example,pos])=>{
    const start=example.toLowerCase().indexOf(term.toLowerCase());
    return {id:uid(),deckId,term,meaning,example,pos:pos??'phrase',ipa:'',englishDefinition:'',collocation:'',clozeStart:start,clozeEnd:start<0?-1:start+term.length,
      alternatives:[],tags:[set.deck.goal,'mẫu'],notes:'Ví dụ tự soạn để luyện từ vựng. Hãy thêm một câu gần với trải nghiệm của bạn.',source:'Nhớ Từ — nội dung mẫu tự soạn',
      difficult:false,suspended:false,revision:1,createdAt:now.toISOString()};
  });
}
export function addStarter(state:AppState,deckId:string,now=new Date()):number {
  const set=content.find(s=>s.deck.id===deckId);
  if (!set) throw new Error('Không tìm thấy bộ mẫu.');
  if (!state.decks.some(d=>d.id===deckId)) state.decks.push({...set.deck});
  let count=0;
  for (const v of starterVocabulary(deckId,now)) {
    if (state.vocabulary.some(x=>duplicateKey(x)===duplicateKey(v))) continue;
    state.vocabulary.push(v);state.cards.push({id:uid(),vocabularyId:v.id,kind:'typing',schedule:newSchedule(now)});count++;
  }
  return count;
}
