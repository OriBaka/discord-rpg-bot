// Four decisions, no failure branch or RNG. Narrative only; rewards live in seasonal_events.
const STEPS=4;
const NIGHTS=[
 {name:'Đêm Hoa Mận',opening:'Hoa mận rơi trắng lối. Đăng Hồ ngoảnh lại: một chiếc đèn lạc đang run rẩy trong bụi gai.'},
 {name:'Đêm Chuông Gió',opening:'Chuông gió ngân mà không có gió. Một chiếc đèn lạc mắc trên cành trúc, gọi tên người đã quên đường về.'},
 {name:'Đêm Trăng Non',opening:'Trăng mỏng như sợi chỉ bạc. Bên gốc thông, chiếc đèn lạc tắt gần hết, vẫn ôm một điều ước chưa thành.'}
];
function view(journey){
 const path=JSON.parse(journey.path),night=NIGHTS[((journey.day%3)+3)%3];
 if(journey.step===STEPS){
  const gentle=path.filter(x=>x===0).length;
  const ending=gentle>=3?{title:'Bến Đèn Đoàn Viên',text:'Những linh hồn nhỏ theo ánh đèn ấm tụ lại thành một mái hiên. Đăng Hồ cuộn đuôi bên bạn; đêm nay không ai phải chờ một mình.'}:gentle<=1?{title:'Đường Sao Xuyên Sương',text:'Dấu chân sáng nối thành một con đường qua rừng. Những người đi sau chỉ cần nhìn lên là biết lối về. Đăng Hồ cất tiếng gọi trong trẻo dưới trời sao.'}:{title:'Giao Ước Nguyệt Đăng',text:'Ánh lửa dịu và bước chân vững gặp nhau giữa cầu. Bạn buộc lời nguyện lên đèn: có người giữ lửa, có người mở đường. Đăng Hồ gật đầu, ba hồi chuông vang xa.'};
  return {title:ending.title,text:`${ending.text}\n\n🏮 Đèn tế đã sáng. **+20 Xu Đèn Xuân** đã được ghi nhận một lần cho hôm nay. Các đoạn kết có thưởng bằng nhau.`,options:[],night:night.name};
 }
 const last=path.at(-1);
 const scenes=[
  {title:'Chiếc đèn lạc',text:night.opening,options:['Ủ đèn trong tay, nghe lời nguyện','Nhờ Đăng Hồ soi lối, tìm đường về']},
  {title:'Cầu sương không bóng',text:(last===0?'Chiếc đèn ấm lại, khe khẽ kể về một người đang đợi bên kia sông.':'Đăng Hồ chạm đuôi lên đèn; một vệt sáng chỉ về phía bờ xa.')+' Trước mặt, cây cầu sương chỉ hiện lên từng nhịp. Bạn sẽ đưa đèn qua thế nào?',options:['Đi chậm, gọi tên từng người đợi','Buộc dải sáng, dẫn mọi người qua']},
  {title:'Người giữ chuông',text:(last===0?'Những cái tên làm sương tan thành giọt.':'Dải sáng căng lên thành lan can bạc.')+' Giữa rừng, người giữ chuông hỏi: “Nếu chỉ còn một ngọn lửa, ngươi muốn giữ điều gì?”',options:['Một chỗ ấm cho người trở về','Một lối sáng cho người lên đường']},
  {title:'Đài nguyện ước',text:(last===0?'Người giữ chuông đặt vào tay bạn một hạt lửa ấm.':'Người giữ chuông trao bạn một tia sáng không tắt trong sương.')+' Đăng Hồ dừng trước đài đá. Chiếc đèn đã tìm được nhà; hãy gửi lời nguyện cuối cùng để thắp đèn tế.',options:['Nguyện không ai bị bỏ lại','Nguyện đường xa luôn có ánh sáng']}
 ];
 return {...scenes[journey.step],night:night.name};
}
module.exports={STEPS,view};
