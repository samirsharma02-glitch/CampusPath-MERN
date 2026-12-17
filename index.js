import 'dotenv/config';
import express from 'express'; import mongoose from 'mongoose'; import bcrypt from 'bcryptjs'; import jwt from 'jsonwebtoken'; import path from 'node:path';
import {createRequire} from 'node:module';
import multer from 'multer';
import nodemailer from 'nodemailer';
import {createPasswordResetToken,hashPasswordResetToken,isPasswordResetToken} from './passwordReset.js';
import {createPasswordResetEmailSender} from './passwordResetEmail.js';
const require=createRequire(import.meta.url);
const pdfParse=require('pdf-parse');
const app=express(); app.use(express.json({limit:'100kb'}));
const resumeUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:2*1024*1024,files:1}});
const {JWT_SECRET,ADMIN_EMAIL,ADMIN_PASSWORD}=process.env;
if(!JWT_SECRET || JWT_SECRET.length<32 || JWT_SECRET.startsWith('replace-')) throw Error('Set a strong JWT_SECRET in .env');
const smtpHost=process.env.SMTP_HOST?.trim();
const smtpPort=Number(process.env.SMTP_PORT||587);
const smtpUser=process.env.SMTP_USER?.trim();
const smtpPassword=process.env.SMTP_PASSWORD?.trim();
const smtpFrom=process.env.SMTP_FROM?.trim()||smtpUser;
const appBaseUrl=process.env.APP_BASE_URL?.trim();
let parsedAppBaseUrl;
try{parsedAppBaseUrl=new URL(appBaseUrl);}catch{}
const appBaseUrlValid=Boolean(parsedAppBaseUrl&&['http:','https:'].includes(parsedAppBaseUrl.protocol)&&!parsedAppBaseUrl.username&&!parsedAppBaseUrl.password);
const smtpCredentialsValid=Boolean(smtpUser)===Boolean(smtpPassword);
const smtpConfigured=Boolean(smtpHost&&smtpFrom&&Number.isInteger(smtpPort)&&smtpPort>0&&smtpPort<=65535&&smtpCredentialsValid);
if(process.env.NODE_ENV==='production'&&appBaseUrlValid&&parsedAppBaseUrl.protocol!=='https:')throw Error('APP_BASE_URL must use HTTPS in production');
const effectiveAppBaseUrl=appBaseUrlValid?appBaseUrl.replace(/\/+$/,''):(process.env.NODE_ENV==='production'?'':'http://localhost:5173');
const resendApiKey=process.env.RESEND_API_KEY?.trim();
const resendFrom=process.env.RESEND_FROM?.trim();
const resendConfigured=Boolean(resendApiKey&&resendFrom);
const mailer=smtpConfigured?nodemailer.createTransport({
  host:smtpHost,
  port:smtpPort,
  secure:smtpPort===465,
  auth:smtpUser?{user:smtpUser,pass:smtpPassword}:undefined,
  connectionTimeout:15000,
  greetingTimeout:15000,
  socketTimeout:15000,
}):null;
const resetEmailConfigured=resendConfigured||Boolean(smtpConfigured&&mailer);
const sendPasswordResetEmail=createPasswordResetEmailSender({resendApiKey,resendFrom,mailer,smtpFrom});
const model=(name,fields)=>mongoose.model(name,new mongoose.Schema(fields,{timestamps:true}));
const User=model('User',{name:String,email:{type:String,unique:true},password:String,role:String,approved:Boolean,department:String,cgpa:Number,year:Number,headline:{type:String,maxlength:160},bio:{type:String,maxlength:2000},location:{type:String,maxlength:100},skills:[{type:String,maxlength:40}],resumeName:String,resumeText:String,resumeUploadedAt:Date,atsScore:Number,atsDetails:{type:mongoose.Schema.Types.Mixed},passwordResetTokenHash:String,passwordResetExpiresAt:Date,passwordResetRequestedAt:Date,tokenVersion:{type:Number,default:0}});
const Drive=model('Drive',{title:String,company:String,owner:mongoose.Schema.Types.ObjectId,description:String,deadline:Date,minCgpa:Number,department:String,questions:[{text:String,options:[String],answer:Number}],codingPrompt:String,mockInterviewEnabled:{type:Boolean,default:false},interviewQuestions:[String]});
const Application=model('Application',{drive:mongoose.Schema.Types.ObjectId,student:mongoose.Schema.Types.ObjectId,status:{type:String,default:'Applied'},score:Number,interview:String,interviewType:String,codingSubmission:String,codingSubmittedAt:Date,codingScore:Number,codingFeedback:String});
Application.schema.index({drive:1,student:1},{unique:true});
const Post=model('Post',{author:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},content:{type:String,required:true,maxlength:5000},likes:[{type:mongoose.Schema.Types.ObjectId,ref:'User'}],comments:[{author:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},text:{type:String,required:true,maxlength:1000},createdAt:{type:Date,default:Date.now}}]});
const Connection=model('Connection',{pairKey:{type:String,unique:true},requester:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},recipient:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},status:{type:String,enum:['PENDING','ACCEPTED'],default:'PENDING'}});
const safe=u=>({id:u.id,name:u.name,email:u.email,role:u.role,approved:u.approved,department:u.department,cgpa:u.cgpa,year:u.year,headline:u.headline||'',bio:u.bio||'',location:u.location||'',skills:u.skills||[],resumeName:u.resumeName||'',resumeUploadedAt:u.resumeUploadedAt||null,atsScore:u.atsScore||0,atsDetails:u.atsDetails||null});
const publicProfile=u=>u?({_id:String(u._id||u.id),name:u.name,role:u.role,department:u.department,year:u.year,headline:u.headline||'',bio:u.bio||'',location:u.location||'',skills:u.skills||[]}):null;
const resumeTokens=value=>[...(String(value||'').toLowerCase().match(/[a-z][a-z0-9+#.-]{1,29}/g)||[])];
const calculateAts=(text,skills)=>{text=String(text||'').replace(/\s+/g,' ').trim();const lower=text.toLowerCase();const wordCount=text?text.split(/\s+/).length:0;const sectionNames=['education','experience','work experience','skills','projects','certifications'];const sectionsFound=sectionNames.filter(name=>lower.includes(name));const contactFound=(/@/.test(text)?1:0)+( /\b(?:\+?\d[\d\s().-]{7,}\d)\b/.test(text)?1:0);const skillMatches=(skills||[]).filter(skill=>lower.includes(String(skill).toLowerCase())).length;const contentScore=Math.min(25,wordCount>=350?25:wordCount>=200?20:wordCount>=100?12:wordCount>=40?6:0);const sectionScore=Math.min(25,sectionsFound.length*5);const contactScore=contactFound===2?15:contactFound===1?8:0;const skillScore=(skills||[]).length?Math.round((skillMatches/(skills||[]).length)*20):10;const detailScore=(/\b(experience|education|project|certification|internship)\b/i.test(text)?15:0)+( /[•\-]\s*\w/.test(text)?10:5);const atsScore=Math.min(100,contentScore+sectionScore+contactScore+skillScore+detailScore);return{atsScore,wordCount,sectionsFound,skillsMatched:skillMatches,skillsTotal:(skills||[]).length,checks:{content:contentScore,sections:sectionScore,contact:contactScore,skills:skillScore,detail:detailScore}}};
const calculateJobMatch=(drive,user,resumeText)=>{
  const driveText=[drive.title,drive.company,drive.description,drive.department,(drive.codingPrompt||''),(drive.interviewQuestions||[]).join(' ')].join(' ').toLowerCase();
  const resumeTextLower=String(resumeText||'').toLowerCase();
  const profileText=[...((user.skills||[])),user.headline,user.bio,user.department].join(' ').toLowerCase();
  const combined=`${profileText} ${resumeTextLower}`;
  const candidateTokens=new Set(resumeTokens(combined));const driveTokens=[...new Set(resumeTokens(driveText))].filter(token=>token.length>2&&!['for','and','with','from','role','work','team','candidate','required','minimum','company'].includes(token));
  const matchedKeywords=driveTokens.filter(token=>candidateTokens.has(token)).slice(0,12);
  const keywordScore=driveTokens.length?Math.round((matchedKeywords.length/Math.min(driveTokens.length,20))*45):0;
  const skillMatches=(user.skills||[]).filter(skill=>candidateTokens.has(String(skill).toLowerCase().replace(/[^a-z0-9+#.-]/g,''))).length;
  const skillScore=(user.skills||[]).length?Math.round(Math.min(1,skillMatches/(user.skills||[]).length)*25):0;
  const departmentMatch=!drive.department||String(drive.department).toLowerCase()===String(user.department||'').toLowerCase();
  const cgpaMatch=Number(user.cgpa||0)>=Number(drive.minCgpa||0);
  const eligibilityScore=(departmentMatch?10:0)+(cgpaMatch?10:0)+(drive.deadline&&new Date(drive.deadline)>new Date()?10:0);
  const total=Math.min(100,keywordScore+skillScore+eligibilityScore);return{...drive.toObject?drive.toObject():drive,matchScore:total,matchedSkills:skillMatches,matchedKeywords};
};
const fail=(res,msg,status=400)=>res.status(status).json({error:msg});
const route=(method,url,fn)=>app[method](url,(req,res,next)=>Promise.resolve(fn(req,res)).catch(next));
app.get('/api/health',(req,res)=>res.json({service:'campuspath',apiVersion:'social-feed-v1'}));
app.use('/api',async(req,res,next)=>{if(['/login','/register','/forgot-password','/reset-password'].includes(req.path))return next();try{const claims=jwt.verify((req.headers.authorization||'').replace(/^Bearer /,''),JWT_SECRET);req.user=await User.findById(claims.sub);if(!req.user||(claims.tokenVersion||0)!==(req.user.tokenVersion||0))throw Error();next()}catch{fail(res,'Please sign in',401)}});
route('post','/api/register',async(req,res)=>{let {name,email,password,role,department,cgpa,year}=req.body; email=String(email||'').trim().toLowerCase();if(!name||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72||!['STUDENT','COMPANY'].includes(role))return fail(res,'Invalid registration details');if(role==='STUDENT'&&(!department||!Number.isFinite(Number(cgpa))||Number(cgpa)<0||Number(cgpa)>10||!Number.isInteger(Number(year))))return fail(res,'Enter valid academic details');await User.create({name,email,password:await bcrypt.hash(password,12),role,approved:role==='STUDENT',department,cgpa:role==='STUDENT'?cgpa:undefined,year:role==='STUDENT'?year:undefined});res.json({ok:true})});
route('post','/api/login',async(req,res)=>{const u=await User.findOne({email:String(req.body.email||'').trim().toLowerCase()});if(!u||typeof req.body.password!=='string'||!await bcrypt.compare(req.body.password,u.password))return fail(res,'Invalid email or password',401);res.json({token:jwt.sign({sub:u.id,tokenVersion:u.tokenVersion||0},JWT_SECRET,{expiresIn:'8h'}),user:safe(u)})});
route('post','/api/forgot-password',async(req,res)=>{
  const email=String(req.body.email||'').trim().toLowerCase();
  const genericMessage='If an account exists for this email, a password reset link will be sent.';
  if(!resetEmailConfigured&&process.env.NODE_ENV==='production')return fail(res,'Password reset email is not configured. Add RESEND_API_KEY and RESEND_FROM in the deployment environment.',503);
  if(!appBaseUrlValid&&process.env.NODE_ENV==='production')return fail(res,'Password reset URL is not configured. Set APP_BASE_URL in the deployment environment.',503);
  if(!/^\S+@\S+\.\S+$/.test(email)||email.length>254)return res.json({message:genericMessage});
  const now=new Date();
  const reset=createPasswordResetToken(now.getTime());
  const resetUser=await User.findOneAndUpdate(
    {email,$or:[{passwordResetRequestedAt:{$exists:false}},{passwordResetRequestedAt:{$lte:new Date(now.getTime()-60000)}}]},
    {$set:{passwordResetTokenHash:reset.tokenHash,passwordResetExpiresAt:reset.expiresAt,passwordResetRequestedAt:now}},
    {new:true},
  );
  if(!resetUser)return res.json({message:genericMessage});
  const resetUrl=`${effectiveAppBaseUrl}/#reset-token=${reset.token}`;
  if(!resetEmailConfigured){
    return res.json({message:'Development reset link created. Open the link below to set a new password.',resetUrl});
  }
  try{
    await sendPasswordResetEmail(resetUser.email,resetUrl);
  }catch(error){
    console.error('[auth] Password reset email delivery failed:',error.message);
    await User.updateOne({_id:resetUser._id,passwordResetTokenHash:reset.tokenHash},{$unset:{passwordResetTokenHash:1,passwordResetExpiresAt:1,passwordResetRequestedAt:1}});
  }
  res.json({message:genericMessage});
});
route('post','/api/reset-password',async(req,res)=>{
  const {token,password}=req.body;
  if(!isPasswordResetToken(token)||typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72)return fail(res,'Reset link or password is invalid or expired');
  const tokenHash=hashPasswordResetToken(token);
  const passwordHash=await bcrypt.hash(password,12);
  const updated=await User.findOneAndUpdate(
    {passwordResetTokenHash:tokenHash,passwordResetExpiresAt:{$gt:new Date()}},
    {$set:{password:passwordHash},$unset:{passwordResetTokenHash:1,passwordResetExpiresAt:1,passwordResetRequestedAt:1},$inc:{tokenVersion:1}},
    {new:true},
  );
  if(!updated)return fail(res,'Reset link or password is invalid or expired');
  res.json({ok:true});
});
route('get','/api/me',async(req,res)=>res.json(safe(req.user)));
route('patch','/api/me',async(req,res)=>{
  const updates={};
  for(const [field,maxLength] of [['headline',160],['bio',2000],['location',100]]){
    if(Object.prototype.hasOwnProperty.call(req.body,field)){
      if(typeof req.body[field]!=='string'||req.body[field].length>maxLength)return fail(res,`${field} must be ${maxLength} characters or fewer`);
      updates[field]=req.body[field].trim();
    }
  }
  if(Object.prototype.hasOwnProperty.call(req.body,'skills')){
    if(!Array.isArray(req.body.skills)||req.body.skills.length>20||req.body.skills.some(skill=>typeof skill!=='string'||!skill.trim()||skill.trim().length>40))return fail(res,'Add up to 20 skills, with each skill 40 characters or fewer');
    updates.skills=[...new Set(req.body.skills.map(skill=>skill.trim()))];
  }
  if(!Object.keys(updates).length)return fail(res,'No profile changes provided');
  Object.assign(req.user,updates);
  await req.user.save();
  res.json(safe(req.user));
});
app.post('/api/resume',(req,res,next)=>resumeUpload.single('resume')(req,res,next));
route('post','/api/resume',async(req,res)=>{
  if(req.user.role!=='STUDENT')return fail(res,'Only students can upload a resume',403);
  if(!req.file)return fail(res,'Choose a PDF or TXT resume');
  const name=String(req.file.originalname||'resume').toLowerCase();
  if(!['.pdf','.txt'].some(ext=>name.endsWith(ext)))return fail(res,'Resume must be a PDF or TXT file');
  let resumeText='';
  if(name.endsWith('.pdf')){
    const parsed=await pdfParse(req.file.buffer);
    resumeText=String(parsed.text||'').replace(/\0/g,' ').trim();
  }else{
    resumeText=req.file.buffer.toString('utf8').replace(/\0/g,' ').trim();
  }
  if(resumeText.length<40)return fail(res,'The resume text is too short or could not be read');
  if(resumeText.length>50000)resumeText=resumeText.slice(0,50000);
  const ats=calculateAts(resumeText,req.user.skills||[]);
  req.user.resumeName=req.file.originalname;
  req.user.resumeText=resumeText;
  req.user.resumeUploadedAt=new Date();
  req.user.atsScore=ats.atsScore;
  req.user.atsDetails=ats;
  await req.user.save();
  res.json({resumeName:req.user.resumeName,resumeUploadedAt:req.user.resumeUploadedAt,atsScore:ats.atsScore,atsDetails:ats});
});
route('get','/api/feed',async(req,res)=>{
  const posts=await Post.find().sort({createdAt:-1}).limit(50)
    .populate('author','name role department headline location skills')
    .populate('comments.author','name role department headline');
  res.json(posts.map(post=>({
    _id:post.id,
    content:post.content,
    createdAt:post.createdAt,
    author:publicProfile(post.author),
    likeCount:post.likes.length,
    likedByMe:post.likes.some(id=>id.equals(req.user._id)),
    comments:post.comments.map(comment=>({
      _id:comment.id,
      text:comment.text,
      createdAt:comment.createdAt,
      author:publicProfile(comment.author),
    })),
  })));
});
route('post','/api/posts',async(req,res)=>{
  if(req.user.role==='COMPANY'&&!req.user.approved)return fail(res,'Your company account must be approved before posting',403);
  const content=req.body.content;
  if(typeof content!=='string'||!content.trim()||content.trim().length>5000)return fail(res,'Post text must contain 1 to 5,000 characters');
  await Post.create({author:req.user._id,content:content.trim()});
  res.status(201).json({ok:true});
});
route('put','/api/posts/:id/reaction',async(req,res)=>{
  if(typeof req.body.liked!=='boolean')return fail(res,'Reaction state must be true or false');
  const update=req.body.liked?{$addToSet:{likes:req.user._id}}:{$pull:{likes:req.user._id}};
  const post=await Post.findByIdAndUpdate(req.params.id,update,{new:true});
  if(!post)return fail(res,'Post not found',404);
  res.json({ok:true,liked:req.body.liked,likeCount:post.likes.length});
});
route('post','/api/posts/:id/comments',async(req,res)=>{
  const text=req.body.text;
  if(typeof text!=='string'||!text.trim()||text.trim().length>1000)return fail(res,'Comment must contain 1 to 1,000 characters');
  const post=await Post.findById(req.params.id);
  if(!post)return fail(res,'Post not found',404);
  post.comments.push({author:req.user._id,text:text.trim()});
  if(post.comments.length>100)post.comments.splice(0,post.comments.length-100);
  await post.save();
  res.status(201).json({ok:true});
});
route('get','/api/network',async(req,res)=>{
  const [people,connections]=await Promise.all([
    User.find({_id:{$ne:req.user._id},$or:[{role:'STUDENT'},{role:'COMPANY',approved:true}]}).select('name role department year headline bio location skills').sort({createdAt:-1}).limit(100),
    Connection.find({$or:[{requester:req.user._id},{recipient:req.user._id}]}).sort({createdAt:-1}).limit(500)
      .populate('requester','name role department year headline bio location skills')
      .populate('recipient','name role department year headline bio location skills'),
  ]);
  res.json({
    people:people.map(publicProfile),
    connections:connections.map(connection=>({
      _id:connection.id,
      status:connection.status,
      requester:publicProfile(connection.requester),
      recipient:publicProfile(connection.recipient),
      createdAt:connection.createdAt,
    })),
  });
});
route('post','/api/network/:id/request',async(req,res)=>{
  if(String(req.user._id)===req.params.id)return fail(res,'You cannot connect with yourself');
  const person=await User.findOne({_id:req.params.id,$or:[{role:'STUDENT'},{role:'COMPANY',approved:true}]});
  if(!person)return fail(res,'Member not found',404);
  const existing=await Connection.findOne({$or:[
    {requester:req.user._id,recipient:person._id},
    {requester:person._id,recipient:req.user._id},
  ]});
  if(existing?.status==='ACCEPTED')return fail(res,'You are already connected',409);
  if(existing)return fail(res,'A connection request is already pending',409);
  const pairKey=[String(req.user._id),String(person._id)].sort().join(':');
  await Connection.create({pairKey,requester:req.user._id,recipient:person._id});
  res.status(201).json({ok:true});
});
route('patch','/api/network/:id',async(req,res)=>{
  const connection=await Connection.findById(req.params.id);
  if(!connection)return fail(res,'Connection request not found',404);
  const userId=String(req.user._id);
  const isRequester=String(connection.requester)===userId;
  const isRecipient=String(connection.recipient)===userId;
  const action=req.body.action;
  if(action==='accept'&&isRecipient&&connection.status==='PENDING'){
    connection.status='ACCEPTED';
    await connection.save();
    return res.json({ok:true,status:connection.status});
  }
  if((action==='ignore'&&isRecipient&&connection.status==='PENDING')||(action==='cancel'&&isRequester&&connection.status==='PENDING')||(action==='remove'&&(isRequester||isRecipient)&&connection.status==='ACCEPTED')){
    await connection.deleteOne();
    return res.json({ok:true});
  }
  return fail(res,'This connection action is not allowed',403);
});
route('get','/api/drives',async(req,res)=>{let filter=req.user.role==='COMPANY'?{owner:req.user._id}:{};res.json(await Drive.find(filter).select('-questions.answer').sort({createdAt:-1}))});
route('get','/api/job-matches',async(req,res)=>{
  if(req.user.role!=='STUDENT')return fail(res,'Job matching is available to students',403);
  const drives=await Drive.find({deadline:{$gt:new Date()}}).select('-questions.answer').sort({deadline:1});
  const appliedIds=new Set((await Application.find({student:req.user._id}).select('drive')).map(application=>String(application.drive)));
  const matches=drives.filter(drive=>!appliedIds.has(String(drive._id))).map(drive=>calculateJobMatch(drive,req.user,req.user.resumeText||'')).sort((a,b)=>b.matchScore-a.matchScore).slice(0,12);
  res.json({resumeUploaded:Boolean(req.user.resumeText),atsScore:req.user.atsScore||0,matches});
});
route('post','/api/drives',async(req,res)=>{
  const u=req.user,b=req.body;
  if(u.role!=='ADMIN'&&!(u.role==='COMPANY'&&u.approved))return fail(res,'Your company account must be approved before publishing a drive',403);
  if(!b.title||!b.company||!b.description||!Number.isFinite(Date.parse(b.deadline))||Date.parse(b.deadline)<=Date.now()||!Number.isFinite(Number(b.minCgpa))||Number(b.minCgpa)<0||Number(b.minCgpa)>10)return fail(res,'Invalid drive details');
  const questions=b.questions||[];
  if(!Array.isArray(questions)||questions.length>20||questions.some(q=>!q||typeof q.text!=='string'||!q.text.trim()||!Array.isArray(q.options)||q.options.length<2||q.options.length>4||q.options.some(option=>typeof option!=='string'||!option.trim())||!Number.isInteger(q.answer)||q.answer<0||q.answer>=q.options.length))return fail(res,'Invalid aptitude questions');
  if(b.codingPrompt!=null&&(typeof b.codingPrompt!=='string'||b.codingPrompt.length>10000))return fail(res,'Coding challenge must be 10,000 characters or fewer');
  if(b.codingPrompt&&!b.codingPrompt.trim())return fail(res,'Enter the coding challenge prompt');
  const interviewQuestions=b.interviewQuestions||[];
  if(!Array.isArray(interviewQuestions)||interviewQuestions.length>12||interviewQuestions.some(question=>typeof question!=='string'||!question.trim()||question.length>500))return fail(res,'Invalid interview preparation questions');
  if(b.mockInterviewEnabled&&interviewQuestions.length===0)return fail(res,'Generate interview questions before publishing this drive');
  res.json(await Drive.create({title:b.title,company:b.company,description:b.description,deadline:b.deadline,minCgpa:b.minCgpa,department:b.department,questions,codingPrompt:b.codingPrompt?.trim()||undefined,mockInterviewEnabled:b.mockInterviewEnabled===true,interviewQuestions:interviewQuestions.map(question=>question.trim()),owner:u._id}));
});
route('post','/api/apply/:id',async(req,res)=>{const u=req.user,d=await Drive.findById(req.params.id);if(u.role!=='STUDENT'||!d||d.deadline<Date.now()||u.cgpa<d.minCgpa||(d.department&&d.department.toLowerCase()!==u.department?.toLowerCase()))return fail(res,'Not eligible for this drive',403);res.json(await Application.create({drive:d._id,student:u._id}))});
route('get','/api/applications',async(req,res)=>{let filter={};if(req.user.role==='STUDENT')filter.student=req.user._id;if(req.user.role==='COMPANY')filter.drive={$in:(await Drive.find({owner:req.user._id}).select('_id')).map(d=>d._id)};res.json(await Application.find(filter).populate({path:'drive',model:Drive,select:'title company questions.text questions.options codingPrompt mockInterviewEnabled interviewQuestions'}).populate({path:'student',model:User,select:'name email department cgpa'}))});
route('post','/api/applications/:id/coding',async(req,res)=>{if(req.user.role!=='STUDENT')return fail(res,'Only students can submit a coding challenge',403);const a=await Application.findOne({_id:req.params.id,student:req.user._id});if(!a)return fail(res,'Application not found',404);const d=await Drive.findById(a.drive);if(!d?.codingPrompt||a.status!=='Applied'||d.deadline<Date.now())return fail(res,'Coding challenge is unavailable',403);if(a.codingScore!=null)return fail(res,'This coding submission has already been reviewed',409);if(typeof req.body.submission!=='string'||!req.body.submission.trim()||req.body.submission.length>20000)return fail(res,'Submission must contain 1 to 20,000 characters');a.codingSubmission=req.body.submission.trim();a.codingSubmittedAt=new Date();await a.save();res.json({ok:true})});
route('patch','/api/applications/:id/coding-review',async(req,res)=>{const a=await Application.findById(req.params.id);if(!a)return fail(res,'Application not found',404);const d=await Drive.findById(a.drive);if(req.user.role!=='ADMIN'&&!(req.user.role==='COMPANY'&&req.user.approved&&d?.owner.equals(req.user._id)))return fail(res,'Forbidden',403);if(!d?.codingPrompt||!a.codingSubmission)return fail(res,'No coding submission to review',404);const score=Number(req.body.score);const feedback=typeof req.body.feedback==='string'?req.body.feedback.trim():'';if(!Number.isInteger(score)||score<0||score>100||feedback.length>2000)return fail(res,'Score must be 0–100 and feedback must be 2,000 characters or fewer');a.codingScore=score;a.codingFeedback=feedback;await a.save();res.json({ok:true,score,feedback})});
route('post','/api/test/:id',async(req,res)=>{const a=await Application.findOne({_id:req.params.id,student:req.user._id});if(!a||a.score!=null||a.status!=='Applied')return fail(res,'Test unavailable');const d=await Drive.findById(a.drive);if(!d||!d.questions.length||d.deadline<Date.now()||!Array.isArray(req.body.answers)||req.body.answers.length!==d.questions.length)return fail(res,'Invalid test');const score=d.questions.reduce((s,q,i)=>s+Number(q.answer===req.body.answers[i]),0);const updated=await Application.findOneAndUpdate({_id:a._id,score:{$exists:false}},{$set:{score}},{new:true});if(!updated)return fail(res,'Already submitted');res.json({score})});
route('patch','/api/applications/:id',async(req,res)=>{const a=await Application.findById(req.params.id);if(!a)return fail(res,'Not found',404);const d=await Drive.findById(a.drive);if(req.user.role!=='ADMIN'&&!(req.user.role==='COMPANY'&&req.user.approved&&d?.owner.equals(req.user._id)))return fail(res,'Forbidden',403);const transitions={Applied:['Interview','Rejected'],Interview:['Selected','Rejected']};if(!transitions[a.status]?.includes(req.body.status))return fail(res,'Invalid status transition');if(req.body.status==='Interview'){if(typeof req.body.interview!=='string'||!req.body.interview.trim())return fail(res,'Enter the interview schedule or meeting link');const interviewType=req.body.interviewType||'INTERVIEW';if(!['INTERVIEW','MOCK_INTERVIEW'].includes(interviewType))return fail(res,'Invalid interview type');if(interviewType==='MOCK_INTERVIEW'&&!d?.mockInterviewEnabled)return fail(res,'Mock interviews are not enabled for this drive');a.interview=req.body.interview.trim();a.interviewType=interviewType;}a.status=req.body.status;await a.save();res.json(a)});
route('get','/api/companies',async(req,res)=>{if(req.user.role!=='ADMIN')return fail(res,'Forbidden',403);res.json((await User.find({role:'COMPANY'})).map(safe))});
route('patch','/api/companies/:id',async(req,res)=>{if(req.user.role!=='ADMIN')return fail(res,'Forbidden',403);await User.updateOne({_id:req.params.id,role:'COMPANY'},{$set:{approved:true}});res.json({ok:true})});
route('get','/api/stats',async(req,res)=>{if(req.user.role!=='ADMIN')return fail(res,'Forbidden',403);const students=await User.find({role:'STUDENT'});const selected=new Set((await Application.distinct('student',{status:'Selected'})).map(String));const departments={};for(const s of students){const k=s.department||'Other';departments[k]??={total:0,selected:0};departments[k].total++;if(selected.has(s.id))departments[k].selected++}const firstMonth=new Date();firstMonth.setUTCDate(1);firstMonth.setUTCHours(0,0,0,0);firstMonth.setUTCMonth(firstMonth.getUTCMonth()-5);const monthlyStudents=Array.from({length:6},(_,index)=>{const month=new Date(firstMonth);month.setUTCMonth(firstMonth.getUTCMonth()+index);return{month:month.toISOString().slice(0,7),students:0}});const monthIndexes=new Map(monthlyStudents.map((entry,index)=>[entry.month,index]));for(const student of students){const month=student.createdAt?.toISOString().slice(0,7);const index=monthIndexes.get(month);if(index!==undefined)monthlyStudents[index].students++}res.json({students:students.length,selected:students.filter(s=>selected.has(s.id)).length,drives:await Drive.countDocuments(),departments,monthlyStudents})});
app.use('/api',(req,res)=>fail(res,'Not found',404));app.use(express.static(path.resolve('dist')));app.get('*',(req,res)=>res.sendFile(path.resolve('dist/index.html')));app.use((e,req,res,next)=>{console.error(e.message);fail(res,e.code===11000?'Record already exists':e.name==='ValidationError'||e.name==='CastError'?'Invalid data':'Server error',e.code===11000?409:400)});
await mongoose.connect(process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/campuspath_mern');await Promise.all([User.init(),Application.init(),Post.init(),Connection.init()]);if(ADMIN_EMAIL&&ADMIN_PASSWORD){if(ADMIN_PASSWORD.length<8||Buffer.byteLength(ADMIN_PASSWORD)>72||ADMIN_PASSWORD.startsWith('replace-'))throw Error('Set a valid ADMIN_PASSWORD');const email=ADMIN_EMAIL.trim().toLowerCase();const existing=await User.findOne({email});if(!existing)await User.create({name:'Administrator',email,password:await bcrypt.hash(ADMIN_PASSWORD,12),role:'ADMIN',approved:true});else if(existing.role!=='ADMIN')throw Error('Admin email already belongs to another role');}app.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('CampusPath server ready'));
