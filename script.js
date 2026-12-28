let Add = document.getElementById("Add");
let List = document.getElementById("List");

let Clear = document.getElementById("Clear");
let Last = document.getElementById("Last");

let Send = document.getElementById("Send");
    
var ListVec = [["Name", "Number", "Price", "Total"]];
var ListPicture = [];

let ImgGroupPath = "Images";

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbx79zGYaA61Z0xu-Gl-sqaogXj9vRDUK71GRVWQ8QHeh8zQgIwXOc3cZ4JtCvMdTOoE/exec"
const SHEET_SCRIPT_URL = APPS_SCRIPT_URL;

Add.addEventListener("click", async function(event)
{
    event.preventDefault();

    const Data =
    [
        document.getElementById("Name").value,
        document.getElementById("Number").value,
    ]
        const picture  = document.getElementById("Picture").files[0];
        if(!picture)
        {
            alert("No image selected");
            return;
        }
        const extension = picture.name.split(".").pop();
 
    // const file = new File([picture], `${Data.name}.${extension}`, { type : picture.type});
    const file = new File([await OptimizeImage(picture, 1200, 0.75)], `${Data[0]}.${extension}`, { type : picture.type});


    if(Data.name !== "" && Data.nbr !== "")
    {
        List.insertAdjacentHTML('beforeend', `<tr> <th>${Data[0]}</th> <th>${Data[1]}</th> </tr>`);
        ListVec.push(Data);

        ListPicture.push(file);
        await SaveList(ListPicture);
    }

    
    document.getElementById("Name").value = ''; 
    document.getElementById("Number").value = 0;
    document.getElementById("Picture").value = '';
})

//important
Clear.addEventListener("click", async function ()
{
    await clearList();
})

//Optional
Last.addEventListener("click", async function ()
{
    if(ListVec.length > 1)
        ListVec.pop();
    
    ListPicture.pop();
    await SaveList(ListPicture);
    
    List.deleteRow(-1);
})


//Envoi
Send.addEventListener('click', async function(event)
{
    event.preventDefault();
    
    const UserData =
    {
        name :document.getElementById("UserName").value,
        fb :document.getElementById("FacebookAccount").value,
        contact :document.getElementById("UserContact").value,
    }

    //console.log(ListVec)
    //console.log(ListPicture)
    
    const folderId = await CreateFolderAndSend(UserData)

    await SendArrayImageToDrive(ListPicture);
    
    await sendToGoogleSheet(ListVec)

    clearList(); 

    window.location.replace('./redirect.html');
}, {once: true})

//DB
function openDB()
{
    return new Promise((resolve, reject) =>
    {
        const request = indexedDB.open("ImageDB", 1);

        request.onupgradeneeded = (event) =>
        {
            const db = event.target.result;
            db.createObjectStore("Stock");
        }

        request.onsuccess = (event) => resolve(event.target.result);
        request.onerror = (event) => reject(event.target.error);
    })
}

async function SaveList(ImageList) {
    const db = await openDB();
    const tx = db.transaction("Stock","readwrite");
    const stack = tx.objectStore("Stock");

    //Personalisez path (nom_pieces)
    stack.put(ImageList, ImgGroupPath);
}

async function LoadList() {
    const db = await openDB();
    const tx = db.transaction("Stock","readonly");
    const stack = tx.objectStore("Stock");

    return new Promise((resolve) =>
    {
        //path personalisé (naom_pieces)
        const request = stack.get(ImgGroupPath);
        
        request.onsuccess = () => resolve(request.result || []);
    });
}

async function FreeCache() {
    const db = await openDB();
    const tx = db.transaction("Stock","readwrite");
    tx.objectStore("Stock").delete(ImgGroupPath);
}

async function clearList() {
    ListVec.length = 0;
    ListVec = ["Name", "Number", "Price"];
    
    ListPicture.length = 0;
    await FreeCache();

    if(List)
    {
        List.replaceChildren();
    }
}



//Preparer les fichier images pour un envoi vers d'autre stockage 
// function prepareFormData(Vector)
// {
//     const formData = new FormData();

//     Vector.foreach((file, index) =>
//     {
//         formData.append(`${ListVec[index].name}`, file, file.name);
//     });

//     return formData;
// }
// const FiletoSend = prepareFormData(ListPicture);


//Image
async function OptimizeImage(file, maxWidth = 1800, quality = 0.8) {
    const BitMapImg = await createImageBitmap(file);
    const crop = { x : 0, y : 0, width : BitMapImg.width,height : BitMapImg.height};

    let targetW = crop.width;
    let targetH = crop.height;

    if(targetW > maxWidth)
    {
        const ratio = maxWidth / targetW;
        targetW = maxWidth;
        targetH = Math.round(crop.height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');

    ctx.drawImage( BitMapImg, crop.x, crop.y, crop.width, crop.height, 0, 0, targetW, targetH);

    BitMapImg.close();

    return new Promise( (resolve, reject) =>
    {
        canvas.toBlob( (blob) => 
        {
            if(blob) resolve(blob);
            else reject(new Error('Error during compression'));
        }, 'image/jpeg', quality);
    })
}

//Refactor
function blobToBase64(blob)
{
    return new Promise((resolve, reject) =>
    {
        const reader = new FileReader();

        reader.onloadend = () =>
        {
            const base64Str = reader.result.split(',')[1];
            resolve(base64Str);
        }
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}
async function SendArrayImageToDrive(imagesArray) {
    for (const file of imagesArray)
    {
        const base64Data = await blobToBase64(file);
        
        const payload = {
            action: 'image',
            image: {
                fileName : file.name,
                mimeType : file.type,
                base64 : base64Data
            }
        }

        const response = await fetch(APPS_SCRIPT_URL,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8',
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();
        console.log(data);
        //const result.push(data.files[0]);
    }
}

async function sendToGoogleSheet(Array) { 
    const payload =
    {
        action: 'sheet',
        line: Array
    }
    try{
        const response = await fetch(SHEET_SCRIPT_URL,
            {
                method: 'POST',
                headers: { 'Content-type': 'text/plain;charset=utf-8'},
                body : JSON.stringify(payload)
            }
        );

        const result = await response.json();

        if(result.status === "success")
        {
            console.log("Saved to drive");
        }
        else
        {
            console.error("script erroe", result.message);
        }
    }
    catch
    {
        console.error("Netorw Erro ");
        
    }
}

async function CreateFolderAndSend(UserData) {
    const payload =
    {
        action: 'UserInformation',
        UserName: UserData.name,
        Facebook: UserData.fb,
        Contact : UserData.contact
    }


    const response = await fetch(SHEET_SCRIPT_URL,
        {
                method: 'POST',
                headers: { 'Content-type': 'text/plain;charset=utf-8'},
                body : JSON.stringify(payload)
        });
}
